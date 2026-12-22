"""Narrow, expiring R2 credentials, made on a trusted computer from the long-lived key and nothing else.

R2 accepts a JWT signed with the long-lived secret as the session token of a temporary credential
(https://developers.cloudflare.com/r2/api/s3/temporary-credentials/, "Locally"). The credential can do only the listed
actions, only under the listed prefixes, until it expires. Its secret key is the SHA-256 of the JWT, and the JWT travels in
the session token: **whoever sees a presigned URL made with a temporary credential can work out the credential itself.** So a
rented host only ever gets URLs signed with a credential made for that one host (the slots below).

A bundle (what the controller is given) holds no long-lived R2 secret. For compactness it carries only the signatures; the
JWTs are rebuilt from the same fixed claims.
"""
import base64
import hashlib
import hmac
import json

BUCKET = "chassidus"
PUBLIC = "transcripts/"
CONTROL = ["GetObject", "HeadObject", "PutObject", "ListObjectsV2"]                 # no delete
CLEAN = ["ListObjectsV2", "DeleteObject", "DeleteObjects"]                          # the scratch folder only
SLOT = ["PutObject", "GetObject"]                                                  # one host's own folder only


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def claims(b, kind, slot=None):
    """The claims of one credential of bundle `b`: `control`, `clean`, or the slot of a rented host."""
    scratch = f"{PUBLIC}_run/{b['scratch']}/"
    prefix, actions = {"control": (PUBLIC, CONTROL), "clean": (scratch, CLEAN),
                       "slot": (f"{scratch}in/{slot}/", SLOT)}[kind]
    host = b["endpoint"].split("//", 1)[1].rstrip("/")
    return {"bucket": BUCKET, "actions": actions, "paths": {"prefixPaths": [prefix], "objectPaths": []},
            "sub": host.split(".", 1)[0], "iss": b["akid"], "aud": host, "iat": b["iat"], "exp": b["exp"]}


def unsigned(c):
    j = lambda x: b64(json.dumps(x, separators=(",", ":")).encode())  # noqa: E731
    return j({"alg": "HS256", "typ": "JWT"}) + "." + j(c)


def sign(secret, c):
    return b64(hmac.new(secret.encode(), unsigned(c).encode(), hashlib.sha256).digest())


def credential(b, kind, slot=None):
    """boto3 arguments of one credential, rebuilt from the bundle's signature."""
    sig = b["slots"][slot] if kind == "slot" else b[kind]
    jwt = unsigned(claims(b, kind, slot)) + "." + sig
    return {"aws_access_key_id": b["akid"], "aws_secret_access_key": hashlib.sha256(jwt.encode()).hexdigest(),
            "aws_session_token": base64.b64encode(b"jwt/" + jwt.encode()).decode()}


def scratch_name(vast_key):
    """The folder of the run's own state. The bucket is public, so its name must not be guessable; it is derived from the
    Vast key so that a renewed bundle finds the same folder."""
    return hmac.new(vast_key.encode(), b"transcripts run scratch", hashlib.sha256).hexdigest()[:40]


def make(endpoint, akid, secret, vast_key, now, days, slots, tag):
    b = {"v": 1, "vast": vast_key, "endpoint": endpoint.rstrip("/"), "akid": akid, "iat": int(now),
         "exp": int(now + days * 86400), "scratch": scratch_name(vast_key), "slots": {}}
    b["control"], b["clean"] = sign(secret, claims(b, "control")), sign(secret, claims(b, "clean"))
    for i in range(slots):
        s = f"{tag}{i:03d}"
        b["slots"][s] = sign(secret, claims(b, "slot", s))
    return b
