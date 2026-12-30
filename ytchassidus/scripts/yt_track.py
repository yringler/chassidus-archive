"""Which audio track of a YouTube video to take: the teacher's own, never YouTube's machine dub.

Every script that downloads YouTube audio takes its -f from FORMAT, adds --print PRINT, and gives yt-dlp's output to
`track` before it keeps the file. YouTube adds dubs in other languages to some videos; asked for "the best audio" it can
hand over one of them, and six classes were published that way (../docs/archive-ingest.md "Dubbed tracks").

By hand: yt-dlp -f "<HAND>" ... , which fails where no track is marked original; see the doc."""
import json
import re

ORIGINAL = 10      # yt-dlp's language_preference of a track YouTube marks as original
_ORIG = 'bestaudio[format_note*=original]'
# opus ~70 kbit/s first: plenty for a 64 kbps mono mp3. The last four are for the usual video with one track, which has no mark
FORMAT = f'{_ORIG}[acodec=opus][abr<=100]/{_ORIG}/250/bestaudio[acodec=opus][abr<=100]/bestaudio[acodec=opus]/bestaudio'
HAND = 'ba[format_note*=original]'
PRINT = 'after_move:TRACK\t%(format_id)s\t%(formats.:.{format_id,language,language_preference,format_note,acodec,vcodec})j'


class NoOriginal(RuntimeError):
    """The file may be a dub: do not keep it."""


def numbered(format_id):
    """250-4: one of several tracks of format 250. (250-drc is the one track with its loudness evened.)"""
    return bool(re.search(r'-\d+$', format_id or ''))


def judge(chosen, formats):
    """'original' (YouTube marks the track so) or 'only' (the video has one track); else raises NoOriginal."""
    audio = [f for f in formats or [] if f.get('acodec') != 'none' and f.get('vcodec') == 'none']
    mine = next((f for f in audio if f.get('format_id') == chosen), None)
    if mine is None:
        raise NoOriginal(f'no original track: format {chosen} is not among the listed audio formats')
    note = (mine.get('format_note') or '').lower()
    if 'original' in note or mine.get('language_preference') == ORIGINAL:
        return 'original'
    langs = sorted({f['language'] for f in audio if f.get('language')})
    if len(langs) > 1:
        raise NoOriginal(f'no original track: {chosen} is not marked original, and the video has {", ".join(langs)[:80]}')
    if any(numbered(f.get('format_id')) for f in audio):
        raise NoOriginal(f'no original track: {chosen} is not marked original, and the video has several tracks')
    if 'dub' in note or '(default)' in note:      # a named track, alone, that is not the original
        raise NoOriginal(f'no original track: the only one listed is {note[:60]!r}')
    return 'only'


def track(stdout):
    """judge() on the PRINT line of yt-dlp's output. No line, or one that cannot be read, is no proof: NoOriginal."""
    line = [x for x in (stdout or '').splitlines() if x.startswith('TRACK\t')]
    try:
        _, chosen, formats = line[-1].split('\t', 2)
        formats = json.loads(formats)
    except (IndexError, ValueError):
        raise NoOriginal('no original track: yt-dlp did not list the tracks') from None
    return judge(chosen, formats)


def unproven(yt_format):
    """True for a `yt_format` of data/audio_pass/ taken from a video with several tracks and not marked original."""
    return numbered((yt_format or '').split(' ')[0]) and not yt_format.endswith(' original')
