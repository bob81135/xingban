"""Current-Windows-user protected store. No unencrypted disk fallback."""

import ctypes as ct
from ctypes import wintypes as wt
import json, os, re, unicodedata
from pathlib import Path
from typing import Literal
from datetime import date
from pydantic import BaseModel, Field, ConfigDict, model_validator

HERE = Path(__file__).resolve().parent
SCHEDULE = json.loads((HERE / "trains.json").read_text(encoding="utf-8"))
STATIONS = SCHEDULE["stations"]
CARDS = {"demo1": "模擬卡 •••• 1234", "demo2": "模擬卡 •••• 8080", "": "不使用模擬卡"}
CARD = re.compile(
    r"(?:[0-9][\s\-‐–—.]*){13,}|(?:信用卡號|卡號|CVV|CVC|安全碼)\s*[:：]?\s*\d{3}", re.I
)


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)


class Profile(Closed):
    name: str = ""
    dob: str = ""
    gender: str = ""
    identity: str = ""
    passport: str = ""
    phone: str = ""
    email: str = ""
    address: str = ""
    card: Literal["", "demo1", "demo2"] = ""
    seat: Literal["不限", "靠窗", "走道"] = "不限"
    premium: int = Field(100, ge=0, le=2000)
    home: str = ""
    office: str = ""
    custom: dict[str, str] = Field(default_factory=dict, max_length=20)

    @model_validator(mode="after")
    def check(self):
        if self.home not in STATIONS + [""] or self.office not in STATIONS + [""]:
            raise ValueError()
        if self.dob and (
            not re.fullmatch(r"\d{4}-\d{2}-\d{2}", self.dob)
            or not date(1900, 1, 1) <= date.fromisoformat(self.dob) <= date.today()
        ):
            raise ValueError()
        for f, v in list(self.model_dump(exclude={"custom"}).items()) + list(
            self.custom.items()
        ):
            raw = unicodedata.normalize("NFKC", str(v))
            key = unicodedata.normalize("NFKC", f)
            if (
                not key.strip()
                or len(key) > 32
                or len(raw) > 120
                or CARD.search(raw)
                or CARD.search(key)
                or re.search(r"卡號|安全碼|cvv|cvc|card.?number", key + " " + raw, re.I)
            ):
                raise ValueError()
        return self


DEMO = Profile(
    name="林小禾",
    dob="1994-05-12",
    phone="09XX-XXX-520",
    identity="T•••••672",
    seat="靠窗",
    premium=100,
    home="台北",
    office="板橋",
    card="demo1",
)


class Blob(ct.Structure):
    _fields_ = [("size", wt.DWORD), ("ptr", ct.POINTER(ct.c_ubyte))]


def protect(data: bytes, decrypt=False):
    if os.name != "nt":
        raise OSError()
    buf = (ct.c_ubyte * len(data)).from_buffer_copy(data)
    inp = Blob(len(data), buf)
    output = Blob()
    fn = (
        ct.windll.crypt32.CryptUnprotectData
        if decrypt
        else ct.windll.crypt32.CryptProtectData
    )
    if not fn(ct.byref(inp), None, None, None, None, 1, ct.byref(output)):
        raise OSError()
    try:
        return ct.string_at(output.ptr, output.size)
    finally:
        ct.memset(output.ptr, 0, output.size)
        ct.windll.kernel32.LocalFree(output.ptr)


class Vault:
    def __init__(self, path):
        self.path = Path(path)

    def read(self):
        if not self.path.exists():
            return Profile()
        return Profile.model_validate_json(protect(self.path.read_bytes(), True))

    def write(self, p):
        data = protect(p.model_dump_json().encode())
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".pending")
        try:
            tmp.write_bytes(data)
            os.replace(tmp, self.path)
        finally:
            tmp.unlink(missing_ok=True)

    def clear(self):
        self.path.unlink(missing_ok=True)
        self.path.with_suffix(".pending").unlink(missing_ok=True)
