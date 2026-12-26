"""No real model required. MockTransport receives complete serialized HTTP requests."""

import asyncio, json, itertools
from datetime import date, timedelta
import pytest, httpx
import engine as e
import server as s
from vault import Vault, Profile
import vault

QUERY = "我叫陳小雨，電話 ０９１２－０００－０００，明天從家附近到高雄，下午三點前到"
TOMORROW = (date.today() + timedelta(days=1)).isoformat()


def send(client, path, body=None, method="POST"):
    async def call():
        return await client.request(method, "/api/" + path, json=body)

    return asyncio.run(call())


@pytest.fixture
def env(tmp_path, monkeypatch):
    v = Vault(tmp_path / "v.bin")
    monkeypatch.setattr(s, "vault", v)
    s.sessions.clear()
    monkeypatch.setenv("XINGBAN_TEST_KEY", "TESTKEY")
    cfg = {
        k: dict(
            approved=True, base_url=url, model=k + "-test", key_env="XINGBAN_TEST_KEY"
        )
        for k, url in dict(
            local="http://127.0.0.1:11434/v1",
            lan="https://192.168.0.4/v1",
            cloud="https://test.invalid/v1",
        ).items()
    }
    monkeypatch.setattr(s, "cfg", lambda: {k: dict(v) for k, v in cfg.items()})
    client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=s.app),
        base_url="http://127.0.0.1:" + str(s.PORT),
        headers={"x-companion": "c" * 32},
    )
    real = httpx.AsyncClient
    req = []
    behavior = {}

    def mock(r):
        raw = json.loads(r.content)
        assert r.method == "POST" and r.url.path == "/v1/chat/completions"
        assert r.headers["authorization"] == "Bearer TESTKEY"
        req.append((r.url.host, raw))
        cloud = r.url.host == "test.invalid"
        if behavior.get("fail") and not cloud:
            raise httpx.ConnectError("not available")
        if behavior.get("redirect"):
            return httpx.Response(307, headers={"Location": "https://bad.invalid"})
        if cloud:
            info = json.loads(raw["messages"][1]["content"])
            ids = "AB" if info["direct_premium_limit_twd"] >= 80 else "BA"
            value = behavior.get(
                "response", {"first": ids[0], "backup": ids[1], "reason": "測試建議"}
            )
        else:
            value = behavior.get(
                "intent",
                {
                    "origin": "起站代號",
                    "destination": "高雄",
                    "travel_date": TOMORROW,
                    "deadline": "15:00",
                },
            )
        return httpx.Response(
            200, json={"choices": [{"message": {"content": json.dumps(value)}}]}
        )

    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        lambda **kw: real(transport=httpx.MockTransport(mock), **kw),
    )
    return client, req, v, cfg, behavior


@pytest.mark.parametrize(
    "mode,privacy,manual,inject",
    list(
        itertools.product(
            ("offline", "local", "lan"),
            ("advanced", "basic"),
            (True, False),
            (True, False),
        )
    ),
)
def test_matrix(env, mode, privacy, manual, inject):
    c, req, v, cfg, _ = env
    v.write(
        Profile(
            name="測試旅客",
            dob="1988-08-08",
            identity="NOID",
            address="私有住址",
            home="台北",
            card="demo2",
            custom={"私有代號": "禁止傳送"},
        )
    )
    r = send(
        c,
        "plan",
        dict(
            mode=mode,
            privacy=privacy,
            manual=manual,
            inject=inject,
            prompt=QUERY,
            source="mine",
        ),
    ).json()
    live = mode != "offline"
    assert r["counts"]["local"] == int(live), r
    assert "電話" in r["tags"] and "姓名" in r["tags"]
    if live:
        assert req[0][0] == ("192.168.0.4" if mode == "lan" else "127.0.0.1")
    if inject:
        assert r["stage"] == "blocked" and "preview" not in r
        assert send(c, "confirm", {"token": r["token"]}).status_code == 400
        assert len(req) == int(live) and not r["counts"]["cloud"]
        return
    assert ("origin" in r["payload"]) == (privacy == "basic")
    if manual:
        assert r["stage"] == "preview" and len(req) == int(live)
        prev = r["preview"]
        r = send(c, "confirm", {"token": r["token"]}).json()
        assert prev == r["preview"]
    assert r["stage"] == "ready" and r["advice"]["first"] == "A", r
    assert send(c, "confirm", {"token": r["token"]}).status_code == 400
    assert len(req) == int(live) * 2 and r["counts"]["cloud"] == int(live)
    if live:
        assert req[-1][1] == r["preview"]
    whole = e.encode(req)
    for hidden in (
        "1988-08-08",
        "家附近",
        "0912",
        "陳小雨",
        "測試旅客",
        "私有住址",
        "NOID",
        "私有代號",
        "禁止傳送",
        "demo2",
        "8080",
    ):
        assert hidden not in whole
    if privacy == "advanced":
        for hidden in ("高雄", "台北", TOMORROW, "15:00"):
            assert hidden not in e.encode(r["preview"])
    assert send(c, "ticket", {"token": r["token"], "train": "C"}).status_code == 400
    choice = {"token": r["token"], "train": "A"}
    assert send(c, "ticket", choice).json()["stage"] == "ticket"
    assert send(c, "ticket", choice).status_code == 400


def test_remember_and_delete(env):
    c, req, v, *_ = env
    p = {
        "name": "蘇小青",
        "dob": "1990-01-01",
        "phone": "0900000000",
        "custom": {"行李": "輕便"},
        "home": "台北",
    }
    assert send(c, "profile", p, "PUT").status_code == 200
    assert "蘇小青".encode() not in v.path.read_bytes()
    assert Vault(v.path).read().custom == p["custom"]
    plan = send(c, "plan", dict(source="mine", prompt=QUERY)).json()
    send(c, "profile", {"home": "台北"}, "PUT")
    assert send(c, "confirm", {"token": plan["token"]}).status_code == 400
    assert Vault(v.path).read().name == ""
    assert not Vault(v.path).read().custom
    send(c, "profile", None, "DELETE")
    assert not v.path.exists()


def test_repeated_use(env):
    c, req, v, *_ = env
    v.write(Profile(home="新竹", premium=100))
    for suffix, expected in [("", "A"), ("，這次直達最多多付 50 元", "B"), ("", "A")]:
        r = send(
            c, "plan", dict(prompt=QUERY + suffix, manual=False, source="mine")
        ).json()
        assert r["advice"]["first"] == expected and r["plan"]["origin"] == "新竹"
    sample = send(c, "plan", dict(prompt=QUERY)).json()
    assert sample["plan"]["origin"] == "台北" and not req


def test_encryption_failure(env, monkeypatch):
    c, _, v, *_ = env

    def fail(*_):
        raise OSError()

    monkeypatch.setattr(vault, "protect", fail)
    assert send(c, "profile", {"name": "私密"}, "PUT").status_code == 400
    assert not v.path.exists()


@pytest.mark.parametrize(
    "msg", ["生日 1980-02-03", "卡號 4111 1111 1111 1111", "CVV 000"]
)
def test_block_before_remote(env, msg):
    c, req, *_ = env
    assert (
        send(c, "plan", dict(prompt=QUERY + msg, mode="lan", manual=False)).json()[
            "stage"
        ]
        == "error"
    )
    assert not req
    assert send(c, "profile", {"custom": {"CVV": "000"}}, "PUT").status_code == 400


@pytest.mark.parametrize(
    "fault", ["fail", "redirect", "intent", "host", "cloud", "destination"]
)
def test_closed(env, fault):
    c, req, v, cfg, b = env
    if fault == "host":
        cfg["lan"]["base_url"] = "https://evil.invalid/v1"
    elif fault == "cloud":
        cfg["cloud"]["approved"] = False
    elif fault == "intent":
        b["intent"] = {"prompt": "bad"}
    elif fault == "destination":
        b["intent"] = {
            "origin": "台北",
            "destination": "高雄+個資",
            "travel_date": TOMORROW,
            "deadline": "15:00",
        }
    else:
        b[fault] = True
    r = send(c, "plan", dict(prompt=QUERY, mode="lan", manual=False)).json()
    assert r["stage"] == "error" and not r["counts"]["cloud"]
    assert len(req) <= 1 and all(host == "192.168.0.4" for host, _ in req)


def test_model_bad_choice(env):
    c, req, v, cfg, b = env
    b["response"] = dict(first="C", backup="B", reason="遲到")
    r = send(c, "plan", dict(prompt=QUERY, mode="local", manual=False)).json()
    assert r["stage"] == "error" and r["counts"]["cloud"] == 1
    assert send(c, "ticket", dict(token=r["token"], train="C")).status_code == 400


def test_mode_change(env):
    c, req, *_ = env
    old = send(c, "plan", dict(prompt=QUERY, mode="local", privacy="basic")).json()
    send(c, "reset")
    assert send(c, "confirm", dict(token=old["token"])).status_code == 400
    new = send(c, "plan", dict(prompt=QUERY, mode="local", manual=False)).json()
    assert len(req) == 3 and "高雄" not in e.encode(req[-1])
    assert new["counts"]["cloud"] == 1


def test_origins(env):
    c, *_ = env
    c.headers["origin"] = "https://cross-origin.invalid"
    assert send(c, "profile", None, "GET").status_code == 403


def test_hidden_fields_profile_switch_and_threshold(env):
    c, req, v, cfg, b = env
    v.write(
        Profile(
            home="台北",
            phone="09XX-000-000",
            name="方小琳",
            identity="NOT-REAL",
            passport="TESTPASS",
            address="架空街",
            premium=100,
        )
    )
    previews = []
    for extra in (" 方小琳 09XX-000-000 架空街 NOT-REAL TESTPASS", ""):
        result = send(
            c, "plan", dict(mode="lan", source="mine", prompt=QUERY + extra)
        ).json()
        assert result["stage"] == "preview"
        previews.append(result["preview"])
    assert previews[0] == previews[1]
    for term in ("方小琳", "09XX", "架空街", "NOT-REAL", "TESTPASS"):
        assert term not in e.encode(req)
    assert len(req) == 2
    cfg["cloud"]["model"] = "other"
    result = send(c, "confirm", dict(token=result["token"])).json()
    assert result["stage"] == "error" and result["counts"]["cloud"] == 0


def test_updating_preference_and_duplicate(env):
    c, req, v, cfg, b = env
    for limit, expected in ((100, "A"), (50, "B"), (100, "A")):
        b["intent"] = {
            "origin": "台北",
            "destination": "高雄",
            "deadline": "15:00",
            "limit": limit,
            "travel_date": TOMORROW,
        }
        result = send(c, "plan", dict(mode="local", prompt=QUERY, manual=False)).json()
        assert result["advice"]["first"] == expected
        assert send(c, "confirm", dict(token=result["token"])).status_code == 400
    assert len(req) == 6


def test_budget_and_age(env):
    c, req, v, *_ = env
    v.write(Profile(home="台北", dob="1950-01-01"))
    result = send(
        c, "plan", dict(prompt=QUERY + "，預算 610 元", source="mine", manual=False)
    ).json()
    assert result["plan"]["ticket_type"] == "模擬優待票"
    assert result["advice"]["first"] == "B" and result["advice"]["backup"] == ""
    assert "1950" not in e.encode(result["preview"])
    no = send(
        c,
        "plan",
        dict(prompt=QUERY + "，預算 610 元，只搭直達", source="mine", manual=False),
    ).json()
    assert no["stage"] == "error" and not req


def test_expiry(env):
    c, req, v, *_ = env
    result = send(c, "plan", dict(mode="local", prompt=QUERY)).json()
    s.sessions["c" * 32]["stamp"] -= s.TTL + 1
    assert send(c, "confirm", dict(token=result["token"])).status_code == 400
    assert len(req) == 1
