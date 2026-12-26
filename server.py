"""Local single-user server for 行伴. Bind only to 127.0.0.1."""

import asyncio, os, sys, secrets, re, time, webbrowser, threading, logging
from pathlib import Path
from datetime import date
from contextlib import asynccontextmanager, suppress
import uvicorn
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
import engine as e
import connections as con
from vault import HERE, Vault, Profile, DEMO, Closed, CARDS
from engine import Stop, RequestData

APPDIR = Path(sys.executable).parent if getattr(sys, "frozen", False) else HERE
CONFIG = APPDIR / "models.toml"
PORT = int(os.getenv("COMPANION_PORT", "8791"))
vault = Vault(
    Path(
        os.environ.get(
            "COMPANION_DATA", Path(os.getenv("LOCALAPPDATA", str(APPDIR))) / "XingBan"
        )
    )
    / "personal.bin"
)
sessions = {}
TTL = 900


def cfg():
    try:
        base = e.config(CONFIG)
    except Exception:
        raise Stop("models.toml 格式錯誤，請更正或移開設定檔。") from None

    return base | con.read(vault.path.with_name("models.bin"))


def sweep():
    for k, v in list(sessions.items()):
        if time.monotonic() - v["stamp"] >= TTL:
            sessions.pop(k, None)


@asynccontextmanager
async def lifespan(_):
    async def gc():
        while True:
            await asyncio.sleep(30)
            sweep()

    task = asyncio.create_task(gc())
    yield
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


def error(s, code=400):
    return JSONResponse({"error": s}, status_code=code)


@app.middleware("http")
async def guard(r: Request, call_next):
    host = r.headers.get("host")
    if host not in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"):
        return error("僅限本機", 403)
    if r.url.path.startswith("/api/"):
        if r.headers.get("origin") not in (None, "http://" + host) or r.headers.get(
            "sec-fetch-site", "same-origin"
        ) not in ("same-origin", "none"):
            return error("來源不符", 403)
        if not re.fullmatch("[a-f0-9-]{32,40}", r.headers.get("x-companion", "")):
            return error("缺少工作階段", 403)
        if int(r.headers.get("content-length", "0")) > 40000:
            return error("輸入過長")
    sweep()
    try:
        resp = await call_next(r)
    except Exception:
        resp = error("處理失敗，請重設後重試。", 500)
    resp.headers.update(
        {
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        }
    )
    return resp


@app.exception_handler(Stop)
async def stopped(r, x):
    return error(str(x))


@app.exception_handler(RequestValidationError)
async def invalid(r, x):
    if r.url.path.startswith("/api/connections/"):
        return error("請檢查模型欄位格式及長度。")
    return error("欄位不合規。請檢查日期、欄位長度與格式，勿輸入真實卡號或安全碼。")


def sid(r):
    return r.headers["x-companion"]


def read_profile():
    try:
        return vault.read()
    except Exception:
        raise Stop("無法解密個人記憶，請使用原本的 Windows 帳戶。") from None


@app.get("/api/status")
async def status():
    try:
        models = e.public_config(cfg())
    except Stop:
        models = e.public_config({})
    return {
        "models": models,
        "stations": e.STATIONS,
        "saved": vault.path.exists(),
        "today": date.today().isoformat(),
    }


@app.post("/api/connections/test")
async def test_connection(draft: con.Draft):
    entry = draft.prepare(cfg())
    start = time.monotonic()
    await con.probe(draft.kind, entry)
    return {"ms": round((time.monotonic() - start) * 1000)}


@app.post("/api/connections/save")
async def save_connection(draft: con.Draft):
    entry = draft.prepare(cfg())
    con.update(vault.path.with_name("models.bin"), draft.kind, entry)
    sessions.clear()
    return e.public_config(cfg())[draft.kind]


@app.delete("/api/connections/{kind}")
async def reset_connection(kind: con.Kind):
    con.update(vault.path.with_name("models.bin"), kind, None)
    sessions.clear()
    return e.public_config(cfg())[kind]


@app.get("/api/profile")
async def profile():
    return read_profile()


@app.put("/api/profile")
async def update(profile: Profile):
    try:
        vault.write(profile)
    except Exception:
        raise Stop("無法加密儲存，未寫入明文。請檢查 Windows 帳戶及權限。") from None
    sessions.clear()
    return {"ok": True}


@app.delete("/api/profile")
async def delete():
    vault.clear()
    sessions.clear()
    return {"ok": True}


@app.post("/api/reset")
async def reset(r: Request):
    sessions.pop(sid(r), None)
    return {"ok": True}


class Submit(Closed):
    token: str


class Choice(Submit):
    train: str


def active(key, token, stage):
    s = sessions.get(key)
    if not s or token != s["token"] or s["stage"] != stage:
        raise Stop("此預覽已失效或已使用，請重新送出需求。")
    return s


def check(key, s):
    if sessions.get(key) is not s or time.monotonic() - s["stamp"] >= TTL:
        raise Stop("設定已變更或工作階段逾時，請重新輸入。")


def out(s):
    return {
        k: v
        for k, v in s.items()
        if k
        in [
            "token",
            "stage",
            "counts",
            "tags",
            "plan",
            "payload",
            "advice",
            "receipt",
            "preview",
            "message",
            "masked",
            "destination",
        ]
    }


def fail(s, x):
    s.update(
        stage="error",
        message=str(x)
        if isinstance(x, Stop)
        else "模型資料不符、日期或金額超出範圍。已停止處理，請重新輸入。",
    )
    return out(s)


@app.post("/api/plan")
async def plan(r: Request, data: RequestData):
    key = sid(r)
    counts = {"cloud": 0, "local": 0}
    s = {
        "stamp": time.monotonic(),
        "stage": "processing",
        "token": secrets.token_urlsafe(24),
        "counts": counts,
        "data": data,
    }
    sessions[key] = s
    try:
        p = DEMO if data.source == "demo" else read_profile()
        local = data.mode
        live = local != "offline"
        settings = cfg() if live else {}
        s["settings"] = settings
        text, tags, aliases = e.clean(data.prompt, p)
        if live:
            e.endpoint(settings, local)
            e.endpoint(settings, "cloud")
            local_body = e.body(
                settings[local]["model"],
                e.LOCAL
                + "今天是"
                + date.today().isoformat()
                + "。允許站名："
                + ",".join(e.STATIONS + list(aliases)),
                text,
            )
            intent = e.Intent.model_validate(
                await e.invoke(settings, local, local_body, counts)
            )
            check(key, s)
        else:
            intent = e.parse(text, aliases)
        s["tags"] = sorted(set(tags + intent.sensitive))
        plan, payload, order = e.build(data, p, intent, aliases)
        s.update(plan=plan, order=order)
        if data.inject:
            payload["phone"] = "TEST-PHONE-FORBIDDEN"
        try:
            s["payload"] = e.verify(payload, data.privacy)
        except (ValidationError, ValueError):
            s.update(
                stage="blocked",
                message="電話欄位禁止外送" if data.inject else "發現未授權欄位",
            )
            return out(s)
        s["preview"] = e.body(
            settings["cloud"]["model"] if live else "offline-example",
            e.CLOUD,
            e.encode(s["payload"]),
        )
        s["destination"] = (
            e.endpoint(settings, "cloud")[0] if live else "僅預覽，未傳送"
        )
        s["stage"] = "preview"
        if not data.manual:
            return await recommend(key, s)
        return out(s)
    except (Stop, ValueError, TypeError) as exc:
        return fail(s, exc)


async def recommend(key, s):
    check(key, s)
    s["stage"] = "waiting"
    try:
        data = s["data"]
        e.verify(s["payload"], data.privacy)
        if data.mode == "offline":
            advice = e.canned(s["plan"], s["order"])
        else:
            if s["settings"] != cfg():
                raise Stop("模型設定已變更，請重新預覽。")
            advice = e.Advice.model_validate(
                await e.invoke(s["settings"], "cloud", s["preview"], s["counts"])
            )
        check(key, s)
        if (
            advice.first not in s["order"]
            or advice.backup == advice.first
            or (advice.backup and advice.backup not in s["order"])
            or (not advice.backup and len(s["order"]) > 1)
        ):
            raise Stop("推薦車次不存在、未符合硬性條件或備選不正確，已阻止出票。")
        p = DEMO if data.source == "demo" else read_profile()
        person = (
            p.name[:1] + "○" + (p.name[-1:] if len(p.name) > 2 else "")
            if p.name
            else "匿名旅客"
        )
        s.update(
            stage="ready",
            advice=advice.model_dump(),
            masked=dict(
                person=person,
                card=CARDS[p.card],
                birthday=bool(p.dob),
                id=bool(p.identity),
            ),
        )
        return out(s)
    except (Stop, ValueError, TypeError) as exc:
        return fail(s, exc)


@app.post("/api/confirm")
async def confirm(r: Request, data: Submit):
    key = sid(r)
    return await recommend(key, active(key, data.token, "preview"))


@app.post("/api/ticket")
async def ticket(r: Request, data: Choice):
    s = active(sid(r), data.token, "ready")
    if (
        not data.train
        or data.train not in (s["advice"]["first"], s["advice"]["backup"])
        or data.train not in s["order"]
    ):
        raise Stop("未通過車次核對。")
    s.update(
        stage="ticket",
        receipt={"number": "XB-" + secrets.token_hex(3).upper(), "train": data.train},
    )
    return out(s)


app.mount("/", StaticFiles(directory=HERE / "dist", html=True))
if __name__ == "__main__":
    import socket

    url = f"http://127.0.0.1:{PORT}/"
    print("XingBan | Local demo  " + url + "   (Ctrl+C to stop)", flush=True)
    sock = socket.socket()
    try:
        sock.bind(("127.0.0.1", PORT))
    except OSError:
        print(
            "Port in use. If XingBan is running, use the existing tab or close the earlier window."
        )
        if "--no-browser" not in sys.argv:
            input("Press Enter to close...")
        sys.exit(1)
    if "--no-browser" not in sys.argv:
        threading.Timer(1, lambda: webbrowser.open(url)).start()
    logging.disable(logging.CRITICAL)
    with suppress(KeyboardInterrupt):
        uvicorn.Server(
            uvicorn.Config(
                app,
                host="127.0.0.1",
                port=PORT,
                access_log=False,
                log_config=None,
                loop="asyncio",
                http="h11",
                ws="none",
            )
        ).run(sockets=[sock])
