"""A stand-in for R2 and its public address, for tests and rehearsals. In memory, on 127.0.0.1 only.

    /pub/<key>          the public address. It does what Cloudflare does: 403 to Python's own User-Agent and JSON or
                        text compressed for who accepts it (both seen 2026-12-22), Content-Encoding: gzip unpacked for
                        who does not accept it (Cloudflare's docs); application/gzip passes through untouched
    /chassidus/<key>    the S3 calls backup.py and store.py use: list (paged), HEAD, PUT with If-None-Match

`faults[key]` = a list of "cut", "corrupt", "500", "404", taken one per public GET ("always:" in front keeps it).
    python transcripts/scripts/fake_r2.py --port 8765       # an empty one, until Ctrl+C
"""
import argparse
import base64
import gzip
import hashlib
import http.server
import threading
import time
from urllib.parse import parse_qs, unquote, urlsplit
from xml.sax.saxutils import escape


class Fake:
    def __init__(self, port=0, page=1000):
        self.objects, self.faults, self.log, self.delay, self.page = {}, {}, [], 0, page
        fake = self

        class Handler(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *a):
                pass

            def do_GET(self):
                fake.get(self)

            do_HEAD = do_GET

            def do_PUT(self):
                fake.put(self)

            def do_DELETE(self):
                fake.log.append(("DELETE", self.path))
                fake.send(self, 500)

        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
        self.server.daemon_threads = True
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.pub = self.url + "/pub/"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()

    def count(self, verb):
        return sum(1 for v, _ in self.log if v == verb)

    @staticmethod
    def send(h, code, body=b"", head=None, cut=False):
        try:
            h.send_response(code)
            for k, v in {"Content-Length": str(len(body)), **(head or {})}.items():
                h.send_header(k, v)
            h.end_headers()
            if h.command != "HEAD":
                h.wfile.write(body[: len(body) // 2] if cut else body)
        except ConnectionError:      # the client was killed: that is one of the tests
            h.close_connection = True
        if cut:
            h.close_connection = True

    def get(self, h):
        u = urlsplit(h.path)
        path, q = unquote(u.path), parse_qs(u.query)
        if path.startswith("/pub/"):
            return self.public(h, path.removeprefix("/pub/"))
        if "list-type" in q:
            return self.listing(h, q)
        key = path.removeprefix("/chassidus/")
        self.log.append((h.command, key))
        o = self.objects.get(key)
        if not o:
            return self.send(h, 404)
        self.send(h, 200, o["body"], {"ETag": f'"{hashlib.md5(o["body"]).hexdigest()}"', **o["head"]})

    def listing(self, h, q):
        prefix, after = q.get("prefix", [""])[0], q.get("continuation-token", [""])[0]
        self.log.append(("LIST", prefix))
        keys = sorted(k for k in self.objects if k.startswith(prefix) and k > after)
        now, more = keys[:self.page], len(keys) > self.page
        body = "".join(f"<Contents><Key>{escape(k)}</Key><Size>{len(self.objects[k]['body'])}</Size>"
                       f"<ETag>&quot;{hashlib.md5(self.objects[k]['body']).hexdigest()}&quot;</ETag></Contents>" for k in now)
        body += f"<IsTruncated>{str(more).lower()}</IsTruncated>"
        body += f"<NextContinuationToken>{escape(now[-1])}</NextContinuationToken>" if more else ""
        self.send(h, 200, f"<ListBucketResult>{body}</ListBucketResult>".encode(), {"Content-Type": "application/xml"})

    def put(self, h):
        key = unquote(urlsplit(h.path).path).removeprefix("/chassidus/")
        body = h.rfile.read(int(h.headers["Content-Length"]))
        if h.headers.get("If-None-Match") == "*" and key in self.objects:
            self.log.append(("REFUSED", key))
            return self.send(h, 412, b"<Error><Code>PreconditionFailed</Code></Error>")
        if base64.b64encode(hashlib.md5(body).digest()).decode() != h.headers.get("Content-MD5"):
            return self.send(h, 400, b"<Error><Code>BadDigest</Code></Error>")
        self.log.append(("OVERWRITE" if key in self.objects else "PUT", key))
        keep = ("content-type", "content-encoding", "cache-control")
        self.objects[key] = {"body": body, "head": {k: v for k, v in h.headers.items()
                                                    if k.lower() in keep or k.lower().startswith("x-amz-meta-")}}
        self.send(h, 200, b"", {"ETag": f'"{hashlib.md5(body).hexdigest()}"'})

    def public(self, h, key):
        self.log.append(("DOWNLOAD", key))
        time.sleep(self.delay)
        if h.headers.get("User-Agent", "").startswith("Python-urllib"):
            return self.send(h, 403)
        fault, left = None, self.faults.get(key)
        if left:
            fault = left[0].removeprefix("always:")
            if not left[0].startswith("always:"):
                left.pop(0)
        o = self.objects.get(key)
        if fault == "500":
            return self.send(h, 500)
        if not o or fault == "404":
            return self.send(h, 404)
        body = o["body"]
        head = {k.lower(): v for k, v in o["head"].items() if not k.lower().startswith("x-amz-")}
        takes = "gzip" in h.headers.get("Accept-Encoding", "")
        if head.get("content-encoding") == "gzip" and not takes:
            body = gzip.decompress(body)
            del head["content-encoding"]
        elif takes and "content-encoding" not in head and head.get("content-type", "").startswith(("application/json", "text/")):
            body, head["content-encoding"] = gzip.compress(body), "gzip"
        if fault == "corrupt":
            body = body[:-20] + bytes(20)
        self.send(h, 200, body, head, cut=fault == "cut")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    f = Fake(ap.parse_args().port)
    print("fake R2 at", f.url, "public at", f.pub, flush=True)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        f.close()
