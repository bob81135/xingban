"""Windows user-scoped overrides for OpenAI-compatible connections."""

import asyncio
import json
import ssl
from typing import Literal
from pydantic import BaseModel, Field
import httpx
import engine as e
from vault import protect

Kind = Literal["local", "lan", "cloud"]


def read(path):
    try:
        return json.loads(protect(path.read_bytes(), True)) if path.exists() else {}
    except Exception:
        raise e.Stop("無法解密模型設定，請使用原 Windows 帳戶。") from None


def update(path, kind, entry):
    values = read(path)
    if entry is None:
        values.pop(kind, None)
    else:
        values[kind] = entry
    tmp = path.with_suffix(".pending")
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp.write_bytes(protect(json.dumps(values).encode()))
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


class Draft(BaseModel):
    kind: Kind
    base_url: str = Field(max_length=1024)
    model: str = Field(max_length=120)
    key: str = Field(default="", max_length=4096)
    clear: bool = False

    def prepare(self, cfg):
        old = cfg.get(self.kind, {})
        url = (
            self.base_url.strip()
            .rstrip("/")
            .removesuffix("/chat/completions")
            .rstrip("/")
        )
        secret = self.key.strip()
        if not url or not self.model.strip():
            raise e.Stop("請填寫 API URL 與模型名稱。")
        if any(not ("!" <= ch <= "~") for ch in url + secret) or any(
            x in url for x in ("?", "#", "@")
        ):
            raise e.Stop("請檢查網址與金鑰格式，網址不可包含登入資訊或查詢參數。")
        if self.kind != "local" and not url.startswith("https://"):
            raise e.Stop("內網與雲端 API URL 必須使用 HTTPS。")
        same = old.get("base_url", "").rstrip("/") == url
        entry = dict(base_url=url, model=self.model.strip(), approved=True, custom=True)
        if same and old.get("ca_file"):
            entry["ca_file"] = old["ca_file"]
        if secret:
            entry["_secret"] = secret
        elif not self.clear:
            if same:
                for key in ("_secret", "key_env"):
                    if key in old:
                        entry[key] = old[key]
            elif e.api_key(old):
                raise e.Stop("網址已變更，請重新輸入 API Key 或選擇本機免金鑰。")
        if self.kind != "local" and not e.api_key(entry):
            raise e.Stop("請輸入 API Key。")
        e.endpoint({self.kind: entry}, self.kind)
        return entry


async def probe(kind, entry):
    url, key = e.endpoint({kind: entry}, kind)
    headers = {"Authorization": "Bearer " + key} if key else {}
    body = dict(
        model=entry["model"],
        messages=[dict(role="user", content="Reply OK")],
        stream=False,
    )
    try:
        ctx = ssl.create_default_context(cafile=entry.get("ca_file"))
        async with (
            asyncio.timeout(25),
            httpx.AsyncClient(
                verify=ctx, trust_env=False, timeout=20, follow_redirects=False
            ) as client,
        ):
            res = await client.post(url, json=body, headers=headers)
            res.raise_for_status()
            content = res.json()["choices"][0]["message"]["content"]
            if not isinstance(content, str) or not content.strip():
                raise ValueError()
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        msg = {
            401: "請檢查 API Key。",
            403: "請確認金鑰與模型權限。",
            404: "請檢查網址和模型名稱。",
            429: "請檢查額度或稍後再試。",
            400: "請檢查模型名稱和 Chat Completions 支援。",
        }.get(code, "服務拒絕請求，請檢查設定。")
        raise e.Stop(f"HTTP {code} · {msg}") from None
    except (TimeoutError, httpx.TimeoutException):
        raise e.Stop("連線逾時，請確認服務已啟動、模型已載入。") from None
    except (httpx.HTTPError, OSError):
        raise e.Stop("無法連線，請檢查網址、服務及 TLS 憑證。") from None
    except Exception:
        raise e.Stop("未收到 Chat Completions 格式的文字回覆。") from None
