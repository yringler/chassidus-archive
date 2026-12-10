"""Shared HTTP client for the otzer fetchers: one sequential client per host, a rate cap,
the stop guard, and an append-only JSONL capture with resume. Python 3 stdlib only.

Stop guard: on 429, 5xx, 403, a Cloudflare/bot-gate HTML page, or 3 consecutive network errors,
back off 30 s, 60 s, 120 s, 240 s, 480 s; abort on the sixth (raise Abort).
Everything fetched is untrusted data: parsed, never executed.
"""
import gzip, json, os, time, urllib.error, urllib.request, zlib
from datetime import datetime, timezone

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')
BACKOFFS = [30, 60, 120, 240, 480]
FINAL = {200, 206, 401, 404}


def now():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


class Abort(Exception):
    pass


class TimeUp(Exception):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


class Client:
    def __init__(self, rate, log, deadline, ok_status=()):
        self.min_iv = 1.0 / rate
        self.last = 0.0
        self.log = log
        self.deadline = deadline
        self.backoffs = 0
        self.neterr = 0
        self.requests = 0
        self.ok_status = set(ok_status)  # statuses that are answers, not guard triggers (e.g. 403 never is)
        self.plain = urllib.request.build_opener()
        self.noredir = urllib.request.build_opener(NoRedirect)

    def _wait(self):
        d = self.last + self.min_iv - time.monotonic()
        if d > 0:
            time.sleep(d)
        self.last = time.monotonic()

    def _backoff(self, reason):
        if self.backoffs >= len(BACKOFFS):
            raise Abort(f'stop guard: {reason} after {self.backoffs} backoffs')
        s = BACKOFFS[self.backoffs]
        self.backoffs += 1
        self.log(f'BACKOFF {self.backoffs}/{len(BACKOFFS)} {s}s: {reason}')
        time.sleep(s)

    def request(self, url, method='GET', headers=None, redirects=True, max_body=None):
        """Return (status, lower-case headers, body bytes). Never returns a guard status."""
        while True:
            if time.monotonic() > self.deadline:
                raise TimeUp()
            self._wait()
            self.requests += 1
            h = {'User-Agent': UA, 'Accept-Encoding': 'gzip'}
            h.update(headers or {})
            req = urllib.request.Request(url, method=method, headers=h)
            op = self.plain if redirects else self.noredir
            try:
                with op.open(req, timeout=90) as r:
                    st, hd = r.status, {k.lower(): v for k, v in r.headers.items()}
                    raw = r.read(max_body) if max_body else r.read()
            except urllib.error.HTTPError as e:
                st, hd = e.code, {k.lower(): v for k, v in (e.headers or {}).items()}
                try:
                    raw = e.read(max_body) if max_body else e.read()
                except Exception:
                    raw = b''
            except Exception as e:
                self.neterr += 1
                self.log(f'neterr {self.neterr} {url}: {e!r}')
                if self.neterr >= 3:
                    self.neterr = 0
                    self._backoff(f'3 consecutive network errors ({e!r})')
                continue
            self.neterr = 0
            if hd.get('content-encoding') == 'gzip' and raw:
                try:
                    raw = gzip.decompress(raw)
                except (OSError, EOFError, zlib.error):
                    pass
            low = raw[:4000].lower() if 'html' in hd.get('content-type', '') else b''
            gate = (b'cf-chl' in low or b'just a moment' in low or b'checking your browser' in low
                    or hd.get('cf-mitigated') == 'challenge')
            if (st == 429 or st >= 500 or st == 403 or gate) and st not in self.ok_status:
                self._backoff(f'HTTP {st}{" gate/challenge page" if gate else ""} at {url}')
                continue
            return st, hd, raw


class Capture:
    def __init__(self, path):
        self.path = path
        self.recs = {}
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if os.path.exists(path):
            with open(path, encoding='utf-8') as f:
                for line in f:
                    try:
                        r = json.loads(line)
                    except ValueError:
                        continue
                    self.recs[r['k']] = r
        self.f = open(path, 'a', encoding='utf-8')

    def done(self, k):
        r = self.recs.get(k)
        return r is not None and r['status'] in FINAL

    def add(self, k, status, body, extra=None):
        r = {'k': k, 'status': status, 't': now(), 'body': body}
        if extra:
            r.update(extra)
        self.recs[k] = r
        self.f.write(json.dumps(r, ensure_ascii=False, separators=(',', ':')) + '\n')
        self.f.flush()


class Run:
    """Log file, deadline and request accounting for one phase run."""

    def __init__(self, work, phase, minutes):
        self.work, self.phase = work, phase
        os.makedirs(os.path.join(work, 'state'), exist_ok=True)
        self.logf = open(os.path.join(work, 'state', f'{phase}.log'), 'a', encoding='utf-8')
        self.deadline = time.monotonic() + minutes * 60
        self.clients = {}

    def client(self, host, rate, **kw):
        self.clients[host] = Client(rate, self.log, self.deadline, **kw)
        return self.clients[host]

    def log(self, msg):
        line = f'{now()} {msg}'
        print(line, flush=True)
        self.logf.write(line + '\n')
        self.logf.flush()

    def finish(self, fn):
        code = 0
        try:
            fn()
        except TimeUp:
            code = 10
        except Abort as e:
            self.log(f'ABORT {self.phase}: {e}')
            code = 3
        word = {0: 'DONE', 10: 'STOPPED max-minutes', 3: 'ABORT'}[code]
        reqs = ' '.join(f'{h}={c.requests}' for h, c in self.clients.items())
        self.log(f'{word} {self.phase}: requests {reqs}')
        with open(os.path.join(self.work, 'state', 'requests.log'), 'a') as f:
            f.write(f'{now()} {self.phase} {reqs}\n')
        if code == 0:
            open(os.path.join(self.work, 'state', f'{self.phase}.done'), 'w').write(now() + '\n')
        return code
