#!/usr/bin/env python3
"""O4: URL manifest for every otzer media file (size, ETag, Last-Modified; no file bytes kept).

  --host linode  HEAD each Linode Object Storage file (up to 4/s). For files WordPress has no
                 metadata for (empty filesize), send GET Range: bytes=0-131071 instead and work out
                 the duration from the MP3 header in memory (ID3v2 skipped; Xing/Info or VBRI frame
                 count; else CBR estimate). The bytes are parsed and discarded, never written.
  --host web     HEAD each file under otzerhachassidus.com/wp-content/uploads/ (1/s). Run after O3.

Reads data/catalog/media/ (the committed shards); writes work/raw/http_head.jsonl.
    python3 -I http_head.py --host linode|web [--max-minutes 100]
"""
import argparse, os, struct, sys, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from netguard import Capture, Run  # noqa: E402

OTZER = os.path.normpath(os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(OTZER, 'scripts'))
from shards import read_shards  # noqa: E402

LINODE = 'us-east-1.linodeobjects.com'
RANGE = 131072

BR = {  # bitrate tables (kbps) [version_group][layer]
    1: {1: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
        2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
        3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]},
    2: {1: [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
        2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
        3: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]}}
SR = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}


def id3_size(b):
    if len(b) >= 10 and b[:3] == b'ID3':
        s = (b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f)
        return 10 + s + (10 if b[5] & 0x10 else 0)
    return 0


def parse_header(b, i):
    if i + 4 > len(b) or b[i] != 0xFF or (b[i + 1] & 0xE0) != 0xE0:
        return None
    ver = (b[i + 1] >> 3) & 3          # 3=MPEG1, 2=MPEG2, 0=MPEG2.5
    lay = 4 - ((b[i + 1] >> 1) & 3)    # 1..3
    bri = b[i + 2] >> 4
    sri = (b[i + 2] >> 2) & 3
    pad = (b[i + 2] >> 1) & 1
    ch = b[i + 3] >> 6
    if ver == 1 or lay == 4 or bri in (0, 15) or sri == 3:
        return None
    br = BR[1 if ver == 3 else 2][lay][bri] * 1000
    sr = SR[ver][sri]
    if lay == 1:
        flen = (12 * br // sr + pad) * 4
        spf = 384
    else:
        spf = 1152 if (lay == 2 or ver == 3) else 576
        flen = spf // 8 * br // sr + pad
    return dict(ver=ver, layer=lay, bitrate=br, sample_rate=sr, mono=ch == 3, flen=flen, spf=spf)


def mp3_duration(b, total, offset=0, id3=None):
    """Return (seconds, method, info) from bytes of an MP3 of `total` bytes. `b` starts at file
    offset `offset` (a second range request past a large ID3v2 tag passes the tag size as id3)."""
    start = id3_size(b) if id3 is None else id3 - offset
    if start >= len(b):
        return None, 'id3_too_big', {'id3_bytes': start}
    i, h = start, None
    while i < len(b) - 4:
        h = parse_header(b, i)
        if h:
            n = i + h['flen']  # require a second frame header to avoid false syncs
            if n + 4 > len(b) or parse_header(b, n):
                break
        i += 1
        h = None
    if not h:
        return None, 'no_frame', {'id3_bytes': start}
    info = {'id3_bytes': start + offset, 'first_frame': i + offset, 'bitrate': h['bitrate'], 'sample_rate': h['sample_rate'],
            'mpeg': {3: '1', 2: '2', 0: '2.5'}[h['ver']], 'layer': h['layer']}
    side = (17 if h['mono'] else 32) if h['ver'] == 3 else (9 if h['mono'] else 17)
    x = i + 4 + side
    if b[x:x + 4] in (b'Xing', b'Info'):
        flags = struct.unpack('>I', b[x + 4:x + 8])[0]
        if flags & 1:
            frames = struct.unpack('>I', b[x + 8:x + 12])[0]
            info['frames'] = frames
            return round(frames * h['spf'] / h['sample_rate'], 3), 'xing', info
    v = i + 4 + 32
    if b[v:v + 4] == b'VBRI':
        frames = struct.unpack('>I', b[v + 14:v + 18])[0]
        info['frames'] = frames
        return round(frames * h['spf'] / h['sample_rate'], 3), 'vbri', info
    if total:
        return round((total - i - offset) * 8 / h['bitrate'], 3), 'cbr_est', info
    return None, 'no_size', info


def req_url(u):
    p = urllib.parse.urlsplit(u)
    return urllib.parse.urlunsplit((p.scheme, p.netloc, urllib.parse.quote(p.path, safe='/'), p.query, ''))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--host', choices=['linode', 'web'], required=True)
    ap.add_argument('--max-minutes', type=float, default=100)
    a = ap.parse_args()
    work = os.path.join(OTZER, 'work')
    run = Run(work, f'o4-{a.host}', a.max_minutes)
    cap = Capture(os.path.join(work, 'raw', 'http_head.jsonl'))
    rows = read_shards(os.path.join(OTZER, 'data', 'catalog', 'media'))
    if a.host == 'linode':
        todo = [r for r in rows if r['host'] == LINODE]
        cl = run.client(LINODE, 4.0)
    else:
        todo = [r for r in rows if r['host'] != LINODE]
        cl = run.client('otzerhachassidus.com', 1.0)

    def go():
        run.log(f'o4 {a.host}: {len(todo)} files')
        n = 0
        for r in todo:
            k = r['id']
            if cap.done(k):
                pr = cap.recs[k].get('probe') or {}
                if pr.get('duration_method') == 'id3_too_big' and pr.get('size'):
                    # second range request just past the large ID3v2 tag (embedded text or art)
                    off = pr['id3_bytes']
                    st, hd, raw = cl.request(req_url(r['url']), headers={
                        'Range': f'bytes={off}-{off + RANGE - 1}', 'Accept-Encoding': 'identity'}, max_body=RANGE)
                    if st == 206:
                        dur, how, info = mp3_duration(raw, pr['size'], offset=off, id3=off)
                        rec = dict(cap.recs[k])
                        rec['probe'] = {'size': pr['size'], 'length_s': dur, 'duration_method': how, 'second_range': True, **info}
                        cap.add(k, rec['status'], rec['body'], {kk: rec[kk] for kk in ('method', 'probe')})
                    del raw
                continue
            url = req_url(r['url'])
            probe = r['host'] == LINODE and r['filesize'] == ''
            if probe:
                st, hd, raw = cl.request(url, headers={'Range': f'bytes=0-{RANGE - 1}', 'Accept-Encoding': 'identity'},
                                         max_body=RANGE)
            else:
                st, hd, raw = cl.request(url, method='HEAD', headers={'Accept-Encoding': 'identity'})
            body = {h: hd.get(h) for h in ('content-length', 'content-range', 'etag', 'last-modified',
                                           'content-type', 'accept-ranges', 'server')}
            extra = {'method': 'range_get' if probe else 'head'}
            if probe and st in (200, 206):
                total = None
                cr = hd.get('content-range') or ''
                if '/' in cr and cr.rsplit('/', 1)[1].isdigit():
                    total = int(cr.rsplit('/', 1)[1])
                elif st == 200 and hd.get('content-length', '').isdigit():
                    total = int(hd['content-length'])
                dur, how, info = mp3_duration(raw, total)
                extra['probe'] = {'size': total, 'length_s': dur, 'duration_method': how, **info}
            del raw
            cap.add(k, st, body, extra)
            n += 1
            if n % 500 == 0:
                run.log(f'o4 {a.host}: {n} requests this run')
    return run.finish(go)


if __name__ == '__main__':
    sys.exit(main())
