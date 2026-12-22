"""Does the controller live with a proxy that lets only listed domains through, as in a Claude Code cloud session?

    python -P transcripts/scripts/vast/test_network.py                      # local stand-ins; needs openssl and boto3, no internet
    python -P transcripts/scripts/vast/test_network.py live BUNDLE_FILE     # the real services through a blocking proxy

Every client runs in a process of its own where connecting to anything but the proxy fails, so a request that goes around the
proxy is caught. `live` runs `cloud.py check` (it rents nothing) and prints which hosts were asked for.
"""
import json
import os
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ALLOW = ["console.vast.ai", "chassidus.torahlearningtools.com", "*.r2.cloudflarestorage.com",
         "pypi.org", "files.pythonhosted.org"]        # the last three are in the cloud's default list

# Runs before the client: no connection but to the proxy
FENCE = """
import os, socket, sys
real = socket.socket.connect
def connect(self, a):
    if self.family in (socket.AF_INET, socket.AF_INET6) and a[0] not in ('127.0.0.1', '::1', 'localhost'):
        raise OSError('WENT AROUND THE PROXY: ' + str(a[0]))
    return real(self, a)
socket.socket.connect = connect
def look(host, *a, _r=socket.getaddrinfo, **k):
    if host not in ('127.0.0.1', '::1', 'localhost'):
        raise OSError('WENT AROUND THE PROXY: ' + str(host))
    return _r(host, *a, **k)
socket.getaddrinfo = look
sys.path[:0] = [%r, %r]
""" % (HERE, os.path.dirname(HERE))


def listed(host, allow):
    return any(host == a or a.startswith("*.") and host.endswith(a[1:]) for a in allow)


class Proxy:
    """An HTTPS proxy. `answers`: with it, it does not go out but answers itself, with its own certificate."""
    def __init__(self, allow, answers=None, cert=None):
        self.allow, self.answers, self.cert, self.asked, self.heads = allow, answers, cert, [], []
        self.s = socket.create_server(("127.0.0.1", 0))
        self.url = f"http://127.0.0.1:{self.s.getsockname()[1]}"
        threading.Thread(target=self.serve, daemon=True).start()

    def serve(self):
        while True:
            try:
                c, _ = self.s.accept()
            except OSError:
                return
            threading.Thread(target=self.one, args=(c,), daemon=True).start()

    @staticmethod
    def head(c):
        b = b""
        while b"\r\n\r\n" not in b:
            x = c.recv(4096)
            if not x:
                break
            b += x
        return b

    def one(self, c):
        try:
            line = self.head(c).split(b"\r\n")[0].decode()
            host, port = line.split()[1].rsplit(":", 1)
            ok = line.startswith("CONNECT") and listed(host, self.allow)
            self.asked.append((host, ok))
            if not ok:
                c.sendall(b"HTTP/1.1 403 Forbidden\r\nx-deny-reason: host_not_allowed\r\nContent-Length: 0\r\n\r\n")
                return c.close()
            c.sendall(b"HTTP/1.1 200 Connection established\r\n\r\n")
            if self.answers:
                ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                ctx.load_cert_chain(*self.cert)
                t = ctx.wrap_socket(c, server_side=True)
                h = self.head(t).decode("latin-1")
                self.heads.append((host, h))
                t.sendall(self.answers(host, h))
                return t.close()
            up = socket.create_connection((host, int(port)), timeout=30)
            threading.Thread(target=self.pipe, args=(up, c), daemon=True).start()
            self.pipe(c, up)
        except (OSError, ssl.SSLError, IndexError, ValueError):
            c.close()

    @staticmethod
    def pipe(a, b):
        try:
            while x := a.recv(65536):
                b.sendall(x)
        except OSError:
            pass
        for s in (a, b):
            try:
                s.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass


def client(code, proxy, **env):
    e = {k: v for k, v in os.environ.items() if k.upper() not in ("NO_PROXY", "SSL_CERT_FILE", "AWS_CA_BUNDLE", "REQUESTS_CA_BUNDLE")}
    e.update(HTTPS_PROXY=proxy.url, https_proxy=proxy.url, HTTP_PROXY=proxy.url, http_proxy=proxy.url, PYTHONIOENCODING="utf-8", **env)
    r = subprocess.run([sys.executable, "-P", "-c", FENCE + code], capture_output=True, text=True, encoding="utf-8", env=e, timeout=600)
    return r.stdout + r.stderr


BUNDLE = """
import r2temp, controller as C, api
b = r2temp.make("https://acc.r2.cloudflarestorage.com", "AKID", "S" * 64, "VASTKEY", __import__("time").time(), 1, 2, "t")
"""


@unittest.skipUnless(shutil.which("openssl"), "needs openssl")
class Behind(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = tempfile.mkdtemp()
        p = lambda n: os.path.join(cls.d, n)  # noqa: E731
        run = lambda *a: subprocess.run(["openssl", *a], check=True, capture_output=True, env={**os.environ, "MSYS_NO_PATHCONV": "1"})  # noqa: E731,E501
        with open(p("x.cnf"), "w") as f:
            f.write("[req]\ndistinguished_name=n\n[n]\n[ca]\nbasicConstraints=critical,CA:true\nkeyUsage=critical,keyCertSign\n"
                    "subjectKeyIdentifier=hash\n[leaf]\nsubjectAltName=DNS:console.vast.ai,DNS:chassidus.torahlearningtools.com,"
                    "DNS:*.r2.cloudflarestorage.com\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid\n")
        run("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", p("ca.key"), "-out", p("ca.pem"), "-days", "2", "-subj",
            "/CN=Test CA", "-config", p("x.cnf"), "-extensions", "ca")
        run("req", "-newkey", "rsa:2048", "-nodes", "-keyout", p("leaf.key"), "-out", p("leaf.csr"), "-subj", "/CN=proxy", "-config",
            p("x.cnf"))
        run("x509", "-req", "-in", p("leaf.csr"), "-CA", p("ca.pem"), "-CAkey", p("ca.key"), "-CAcreateserial", "-out", p("leaf.pem"),
            "-days", "2", "-extfile", p("x.cnf"), "-extensions", "leaf")
        cls.ca, cls.cert = p("ca.pem"), (p("leaf.pem"), p("leaf.key"))

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.d, ignore_errors=True)

    @staticmethod
    def answers(host, head):
        if host == "console.vast.ai":
            b = json.dumps({"credit": 12.5, "balance": 0}).encode()
            return b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: %d\r\n\r\n" % len(b) + b
        if host.endswith("r2.cloudflarestorage.com") and "/chassidus/" in head.split("\r\n")[0]:
            b = b"<?xml version='1.0'?><Error><Code>NoSuchKey</Code><Message>no</Message></Error>"
            return b"HTTP/1.1 404 Not Found\r\nContent-Type: application/xml\r\nConnection: close\r\nContent-Length: %d\r\n\r\n" % len(b) + b
        if host == "chassidus.torahlearningtools.com":
            return b"HTTP/1.1 302 Found\r\nLocation: https://elsewhere.example/\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"
        return b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"

    def test_blocked_domains_are_named(self):
        code = BUNDLE + "try:\n    C.network(b)\nexcept C.Stop as e:\n    print('STOP:', e)\n"
        out = client(code, Proxy([]))
        for d in ("console.vast.ai", "chassidus.torahlearningtools.com", "*.r2.cloudflarestorage.com", "Allowed domains"):
            self.assertIn(d, out)
        out = client(code, Proxy(["console.vast.ai", "*.r2.cloudflarestorage.com"], self.answers, self.cert), SSL_CERT_FILE=self.ca)
        self.assertIn("may not reach chassidus.torahlearningtools.com.", out)

    def test_every_client_uses_the_proxy_and_this_machines_certificates(self):
        code = BUNDLE + ("C.trust()\nC.network(b)\napi.KEY = b['vast']\nprint('balance', api.balance())\n"
                         "print('object', C.Cloud(b).get('transcripts/x'))\n")
        p = Proxy(ALLOW, self.answers, self.cert)
        out = client(code, p, SSL_CERT_FILE=self.ca)
        self.assertIn("balance 12.5", out)
        self.assertIn("object (None, None)", out)
        self.assertNotIn("AROUND", out)
        self.assertNotIn("elsewhere.example", [h for h, _ in p.asked])
        self.assertTrue(any(h == "console.vast.ai" and "authorization: bearer vastkey" in x.lower() for h, x in p.heads))

    def test_unknown_certificate_is_said_plainly(self):
        out = client(BUNDLE + "try:\n    C.network(b)\nexcept C.Stop as e:\n    print('STOP:', e)\n", Proxy(ALLOW, self.answers, self.cert))
        self.assertIn("certificates here are not accepted", out)

    def test_key_left_to_the_proxy(self):
        """With the Vast key as a network secret, nothing of it is sent from here."""
        p = Proxy(ALLOW, self.answers, self.cert)
        out = client(BUNDLE + "api.KEY = api.BY_PROXY\nprint('balance', api.balance())\n", p, SSL_CERT_FILE=self.ca)
        self.assertIn("balance 12.5", out)
        self.assertFalse(any("authorization" in x.lower() for _, x in p.heads))


def live(bundle):
    p = Proxy(ALLOW)
    with open(os.path.expanduser(bundle), encoding="utf-8") as f:
        secret = f.read().strip()
    out = client("import cloud\nsys.exit(cloud.main(['check']) or cloud.main(['status']))\n", p, TRANSCRIPTS_RUN=secret)
    print(out)
    print("asked for:", sorted({h if not h.endswith("cloudflarestorage.com") else "<account>.r2.cloudflarestorage.com" for h, _ in p.asked}))
    print("blocked:", sorted({h for h, ok in p.asked if not ok}))


if __name__ == "__main__":
    if sys.argv[1:2] == ["live"]:
        live(sys.argv[2])
    else:
        unittest.main()
