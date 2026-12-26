import asyncio
import httpx
import pytest
import server as s
from vault import Vault


@pytest.fixture
def setup(tmp_path, monkeypatch):
    monkeypatch.setattr(s, "vault", Vault(tmp_path / "personal.bin"))
    monkeypatch.setattr(s, "CONFIG", tmp_path / "models.toml")
    client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=s.app),
        base_url=f"http://127.0.0.1:{s.PORT}",
        headers={"x-companion": "c" * 32},
    )

    def call(action, data=None, method="POST"):
        return asyncio.run(client.request(method, "/api/" + action, json=data))

    return call


draft = dict(
    kind="cloud",
    model="test",
    base_url="https://example.invalid/v1/chat/completions",
    key="fake-test-secret",
)


def test_persistence(setup):
    r = setup("connections/save", draft)
    assert r.status_code == 200 and r.json()["has_key"]
    assert (
        draft["key"] not in r.text
        and draft["key"] not in setup("status", method="GET").text
    )
    assert (
        draft["key"].encode() not in s.vault.path.with_name("models.bin").read_bytes()
    )
    assert (
        setup("connections/save", dict(draft, key="", model="test-2")).status_code
        == 200
    )
    assert s.e.endpoint(s.cfg(), "cloud") == (draft["base_url"], draft["key"])
    changed = dict(draft, key="", base_url="https://other.invalid/v1")
    assert setup("connections/test", changed).status_code == 400
    assert setup("connections/save", changed).status_code == 400
    assert not setup("connections/cloud", method="DELETE").json()["ready"]
    assert s.cfg() == {}


@pytest.mark.parametrize(
    "kind,url",
    [
        ("local", "https://example.invalid/v1"),
        ("cloud", "http://example.invalid/v1"),
        ("cloud", "https://example.invalid/v1?k=k"),
        ("lan", "https://example.invalid/v1"),
    ],
)
def test_restrict(setup, kind, url):
    assert (
        setup("connections/save", dict(draft, kind=kind, base_url=url)).status_code
        == 400
    )


@pytest.mark.parametrize("status", [200, 401, 404, 429, 503])
def test_probe(setup, monkeypatch, status):
    requests = []

    def mock(req):
        requests.append(req)
        return httpx.Response(
            status, json={"choices": [{"message": {"content": draft["key"]}}]}
        )

    real = httpx.AsyncClient
    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        lambda **kw: real(transport=httpx.MockTransport(mock), **kw),
    )
    res = setup("connections/test", draft)
    assert res.is_success == (status == 200)
    assert draft["key"] not in res.text
    assert len(requests) == 1 and str(requests[0].url) == draft["base_url"]
    assert requests[0].headers["Authorization"] == "Bearer " + draft["key"]
    assert b"Reply OK" in requests[0].content
    assert not s.cfg()
