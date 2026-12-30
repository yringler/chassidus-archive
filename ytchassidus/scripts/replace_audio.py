"""Replace the audio of single videos, in place, with files downloaded by hand: for a video whose copy turned out to be
YouTube's machine dub (docs/archive-ingest.md "Dubbed tracks").

    python ytchassidus/scripts/replace_audio.py --lang eng N=FILE [N=FILE ...]  # check only
    python ytchassidus/scripts/replace_audio.py --lang eng --backup DIR --apply N=FILE    # copy the old mp3 to DIR, then replace
    ... --project dalfin                                                              # a video of another channel

The mp3 is made as audio_pass.py makes it and keeps its R2 key, so every address stays. It refuses a file whose own
language tag is not --lang (the language taught, as ffprobe names it: eng, heb, yid) or whose length is not the video's. Updates data/audio_pass/, data/r2/ and the
manifest in R2; each upload is read back. For another channel the new audio is also compared with every copied
source and the archive, as audio_pass.py does (the dub's envelope matched nothing), and must be `new`. Needs ffmpeg, boto3 and the R2 variables of audio_pass.py."""
import argparse
import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import audio_pass as AP  # noqa: E402
import yt_project  # noqa: E402


def probe(path):
    p = subprocess.run(['ffprobe', '-v', 'error', '-protocol_whitelist', 'file', '-select_streams', 'a:0', '-of', 'json',
                        '-show_entries', 'format=duration,bit_rate:stream=codec_name:stream_tags=language', str(path)],
                       capture_output=True, text=True, check=True)
    d = json.loads(p.stdout)
    s = d['streams'][0]
    return float(d['format']['duration']), s['codec_name'], (s.get('tags') or {}).get('language'), int(d['format']['bit_rate']) // 1000


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('files', nargs='+', metavar='N=FILE')
    ap.add_argument('--lang', required=True)   # no default: a dub into English of a Yiddish class would pass
    ap.add_argument('--project')
    ap.add_argument('--backup', type=Path)
    ap.add_argument('--apply', action='store_true')
    a = ap.parse_args()
    if a.apply and not a.backup:
        sys.exit('--apply needs --backup')
    P = yt_project.Project(a.project)
    AP.configure(P)
    data = Path(P.data)
    rows = {r['n']: r for r in AP.shards.read_shards(str(data / 'audio_pass'))}
    places = {r['key']: r for r in AP.shards.read_shards(str(data / 'r2'))}
    todo, found = {}, {}      # found: audio_match's answers, for a channel other than @chassidus
    for arg in a.files:
        n, f = arg.split('=', 1)
        r, (dur, codec, lang, kbps) = rows[int(n)], probe(f)
        if lang != a.lang:
            sys.exit(f'{n}: the file says its language is {lang}, not {a.lang}')
        if abs(dur - r['duration_s']) > 2:
            sys.exit(f'{n}: the file lasts {dur} s, the video {r["duration_s"]} s')
        todo[int(n)] = (Path(f), f'original track {codec} {kbps}k {Path(f).suffix[1:]}')
        print(n, r['video_id'], f'{dur:.0f} s', lang, '->', places[int(n)]['r2_key'])
    r2 = AP.r2_client() if a.apply or not P.own else None
    if not P.own:
        sys.path.insert(0, str(AP.ROOT / 'drive-sync' / 'scripts'))
        import match_store
        with open(Path(P.root) / 'sync.json', encoding='utf-8') as f:
            matcher = match_store.matcher(json.load(f), r2)
        for r in AP.shards.read_shards(str(AP.ROOT / 'chasidut' / 'data' / 'r2')):     # the same bytes as the site's, which may be blocked
            if r['status'] == 'ok' and (k := ('chasidut', r['key'])) in matcher.archive.play:
                matcher.archive.play[k] = (r['public_url'], r['bytes'], matcher.archive.play[k][2])
        titles = {r['n']: r['title'] for r in AP.shards.read_shards(str(data / 'items'))}
        def compare(n):
            f = todo[n][0]
            m = matcher.check(f'{P.name}/yt:{rows[n]["video_id"]}', f, titles[n], None, AP.file_hashes(f)[0])
            print(n, m['verdict'], m['same_as'], m['score'], m.get('error') or '', flush=True)
            return m
        with ThreadPoolExecutor(8) as ex:
            found = dict(zip(todo, ex.map(compare, todo)))
        if bad := [n for n, m in found.items() if m['verdict'] != 'new']:
            sys.exit(f'not new, so look at them first: {bad}')
    if not a.apply:
        return
    a.backup.mkdir(parents=True, exist_ok=True)
    man = json.loads(r2.s3.get_object(Bucket=r2.bucket, Key=r2.check(AP.MANIFEST_KEY))['Body'].read())
    for n, (f, fmt) in todo.items():
        r, key = rows[n], places[n]['r2_key']
        old = r2.head(key)
        body = r2.s3.get_object(Bucket=r2.bucket, Key=r2.check(key))['Body'].read()
        assert len(body) == old['ContentLength'] == places[n]['bytes'], f'{n}: R2 does not hold the file the data names'
        (a.backup / f'{n}-{r["video_id"]}-dubbed.mp3').write_bytes(body)
        with tempfile.TemporaryDirectory() as t:
            out = Path(t) / 'out.mp3'
            subprocess.run(AP.ffmpeg_mp3(f, out), check=True)
            dur = AP.ffprobe_duration(out)
            assert abs(dur - r['duration_s']) <= 2
            src = AP.file_hashes(f)[0]
            meta = {'source-sha256': src, 'source-url': f'https://www.youtube.com/watch?v={r["video_id"]}',
                    'method': AP.METHOD['mp3'], 'video-id': r['video_id'], 'yt-format': fmt}
            sha, md5, size = AP.put_verified(r2, key, out, 'audio/mpeg', meta)
            if old.get('ContentDisposition'):      # the download name, as r2_move.py set it
                r2.s3.copy_object(Bucket=r2.bucket, Key=r2.check(key), CopySource={'Bucket': r2.bucket, 'Key': key},
                                  MetadataDirective='REPLACE', ContentType='audio/mpeg', CacheControl=AP.CACHE_CONTROL,
                                  ContentDisposition=old['ContentDisposition'], Metadata=dict(meta, sha256=sha))
                h = r2.head(key)
                assert h['ContentLength'] == size and h['ETag'].strip('"') == md5 and h['Metadata']['sha256'] == sha
        r.update(yt_format=fmt, yt_bytes=f.stat().st_size, yt_sha256=src, bytes=size, sha256=sha, md5=md5, out_duration_s=dur,
                 audio_format=f'mp3 {AP.MP3_KBPS}k mono {AP.MP3_RATE} Hz (libmp3lame) from youtube {fmt}', uploaded_at=AP.now(), updated=AP.now())
        if n in found:
            r['match'] = found[n]
            r2.put_bytes(f'{AP.R2_ROOT}catalog/envelopes/yt/{r["video_id"]}.npy',
                         matcher.store.path(f'{P.name}/yt:{r["video_id"]}').read_bytes(), 'application/octet-stream', 'no-cache')
        places[n].update(bytes=size, duration_s=dur)
        man['files'][str(n)] = {c: r[c] for c in AP.COLS if c != 'n'}
        print(n, 'replaced', size, md5)
    built = 'ytchassidus/scripts/audio_pass.py'
    AP.shards.write_shards(str(data / 'audio_pass'), [rows[n] for n in sorted(rows)], 'n', shard_rows=500, built_by=built)
    AP.shards.write_shards(str(data / 'r2'), [places[n] for n in sorted(places)], 'key', shard_rows=500, built_by=built)
    man['updated_at'] = AP.now()
    man['counts']['bytes'] = sum(x['bytes'] or 0 for x in man['files'].values() if x['state'] == 'uploaded')
    r2.put_bytes(AP.MANIFEST_KEY, json.dumps(man, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
                 'application/json; charset=utf-8', 'no-cache')


if __name__ == '__main__':
    main()
