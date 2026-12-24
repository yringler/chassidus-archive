"""Which YouTube channel and project folder the ytchassidus scripts work on.

Default: @chassidus, in ytchassidus/, exactly as before. With `--project NAME` on the command line (a project folder
whose sync.json has "youtube": {"channel": "https://www.youtube.com/@..."}) fetch.py and build.py work on that
channel: captures in NAME/raw/youtube/, tables in NAME/data/youtube/. The speaker rules of rules.py and
ingest_rules.py were written for @chassidus's titles, so they run only there.
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.dirname(HERE)
MONO = os.path.dirname(HOME)
CHANNEL_RE = re.compile(r'https://www\.youtube\.com/@[\w.-]+')


class Project:
    def __init__(self, name=None, mono=MONO):
        self.name = name or 'ytchassidus'
        self.own = self.name == 'ytchassidus'
        self.root = os.path.join(mono, self.name)
        if self.own:
            self.channel, self.first_capture = 'https://www.youtube.com/@chassidus', '2026-12-18'
            self.raw, self.data = os.path.join(self.root, 'raw'), os.path.join(self.root, 'data')
            self.shorts = False
            return
        if not re.fullmatch(r'[a-z0-9]+', self.name):
            sys.exit(f'bad project name {self.name!r}')
        with open(os.path.join(self.root, 'sync.json'), encoding='utf-8') as f:
            yt = json.load(f).get('youtube') or {}
        self.channel, self.first_capture = yt.get('channel') or '', yt.get('first_capture')
        self.shorts = yt.get('shorts') is True     # list the Shorts tab too (YouTube gives no length or date there)
        if not CHANNEL_RE.fullmatch(self.channel):
            sys.exit(f'{self.name}/sync.json: youtube.channel must be https://www.youtube.com/@handle')
        self.raw, self.data = os.path.join(self.root, 'raw', 'youtube'), os.path.join(self.root, 'data', 'youtube')


def take(argv):
    """Remove `--project NAME` from argv (in place) and return its Project."""
    if '--project' not in argv:
        return Project()
    i = argv.index('--project')
    if i + 1 >= len(argv):
        sys.exit('--project needs a name')
    name = argv[i + 1]
    del argv[i:i + 2]
    return Project(name)
