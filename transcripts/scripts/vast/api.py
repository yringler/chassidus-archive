"""Vast.ai REST client. The only place that reads the API key.

The key is read from a file outside the repository (VAST_ENV_FILE, default ~/vast.env, one line
VAST_API_KEY=...), sent as an Authorization header and never printed, logged or passed to a
child process. Errors are reported without headers or request objects.
"""
import json
import os
import time
import urllib.error
import urllib.request

BASE = "https://console.vast.ai/api"


class ApiError(RuntimeError):
    def __init__(self, status, body):
        super().__init__(f"HTTP {status}: {body[:400]}")
        self.status = status


KEY = None       # set by the controller, which gets the key from a secret and has no file
BY_PROXY = "-"   # as KEY: send no key, the cloud environment's proxy adds it to the request (a "network secret")


def _key():
    if KEY:
        return KEY
    path = os.environ.get("VAST_ENV_FILE") or os.path.join(os.path.expanduser("~"), "vast.env")
    with open(path, encoding="utf-8-sig") as f:
        for line in f:
            k, _, v = line.strip().partition("=")
            if k.strip() == "VAST_API_KEY":
                return v.strip().strip("'\"")
    raise RuntimeError(f"no VAST_API_KEY line in {path}")


def call(method, path, body=None, tries=5):
    """One API call. Retries 429 and 5xx, and network errors, with a growing pause."""
    data = None if body is None else json.dumps(body).encode()
    for attempt in range(tries):
        key = _key()
        req = urllib.request.Request(BASE + path, data=data, method=method, headers={
            **({} if key == BY_PROXY else {"Authorization": "Bearer " + key}), "Content-Type": "application/json",
            "Accept": "application/json", "User-Agent": "batch-runner/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                text = r.read().decode("utf-8", "replace")
            return json.loads(text) if text.strip() else {}
        except urllib.error.HTTPError as e:
            text = e.read().decode("utf-8", "replace")
            # a create that failed on the server side must not be sent twice
            if (e.code == 429 or (e.code >= 500 and method != "PUT")) and attempt < tries - 1:
                time.sleep(3 * (attempt + 1))
                continue
            raise ApiError(e.code, text) from None
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if method == "PUT" or attempt == tries - 1:
                raise ApiError(0, repr(e)) from None
            time.sleep(3 * (attempt + 1))


def balance():
    """Prepaid credit left, in dollars."""
    u = call("GET", "/v0/users/current/")
    return float(u.get("credit") or 0.0) + float(u.get("balance") or 0.0)


def instances():
    """Every instance on the account, stopped ones included (they bill for storage)."""
    out, token = [], None
    while True:
        r = call("GET", "/v1/instances/?limit=25" + (f"&after_token={token}" if token else ""))
        out += r.get("instances") or []
        token = r.get("next_token")
        if not token:
            return out


def instance(iid):
    r = call("GET", f"/v0/instances/{int(iid)}/?owner=me")
    return r.get("instances") or None


def charges(since, until):
    """What Vast billed per instance between two epochs (its own record; lags by some minutes)."""
    from urllib.parse import quote
    out, token = [], None
    while True:
        q = {"select_filters": {"day": {"gte": int(since), "lte": int(until)}}, "latest_first": True, "limit": 100,
             "format": "tree"}
        if token:
            q["after_token"] = token
        r = call("GET", "/v0/charges/?" + "&".join(f"{k}={quote(v if isinstance(v, str) else json.dumps(v))}" for k, v in q.items()))
        out += r.get("results") or []
        token = r.get("next_token")
        if not token:
            return out


def offers(gpu=None, kind="on-demand", limit=1000, disk_gb=20, **extra):
    """Rentable single offers from verified hosts, cheapest first."""
    q = {"verified": {"eq": True}, "external": {"eq": False}, "rentable": {"eq": True}, "rented": {"eq": False},
         "order": [["dph_total", "asc"]], "type": kind, "limit": limit, "allocated_storage": disk_gb}
    if gpu:
        q["gpu_name"] = {"in": [gpu] if isinstance(gpu, str) else list(gpu)}
    q.update(extra)
    return call("POST", "/v0/bundles/", q).get("offers") or []


def create(offer_id, body):
    r = call("PUT", f"/v0/asks/{int(offer_id)}/", body)
    if not r.get("success") or not r.get("new_contract"):
        raise ApiError(200, json.dumps(r))
    return int(r["new_contract"])


def attach_key(iid, public_key):
    """Give one instance an SSH public key (nothing is registered on the account)."""
    return call("POST", f"/v0/instances/{int(iid)}/ssh/", {"ssh_key": public_key})


def destroy(iid):
    try:
        return call("DELETE", f"/v0/instances/{int(iid)}/", {})
    except ApiError as e:
        if e.status == 404:
            return {"success": True, "msg": "already gone"}
        raise
