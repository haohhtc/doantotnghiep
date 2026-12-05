# Phan quyen du lieu theo chi nhanh/NPP cho cac AI service (dung chung).
# Frontend gui JWT cua Backend (header Authorization) -> xac thuc chu ky HS256 bang cung secret voi
# Backend (app.jwt.secret / bien moi truong JWT_SECRET), roi doc cac claim:
#   tenant   - Cong ty cap token (phai khop X-Tenant cua request)
#   ho       - True = cap HO (adminHO): xem duoc moi chi nhanh
#   branches - danh sach ma chi nhanh duoc gan (adminNPP_xx): CHI duoc xem cac chi nhanh nay
# KHONG tin role/branchCode Frontend tu gui (sua duoc tren trinh duyet) - chi tin token da ky.
import base64
import hashlib
import hmac
import json
import os
import time

from fastapi import HTTPException, Request

JWT_SECRET = os.environ.get("JWT_SECRET", "change-me-to-a-long-random-secret").encode("utf-8")


def _b64url_decode(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


# jjwt (Backend, Keys.hmacShaKeyFor) TU CHON thuat toan theo do dai secret: 32-47 byte -> HS256,
# 48-63 -> HS384, >=64 -> HS512. Secret mac dinh luc dev (33 byte) ra HS256, nhung secret ngau nhien
# dai tren server ra HS512 -> truoc day chi kiem HS256 nen moi token deu bi tu choi (401). Doc "alg"
# trong header nhung CHI chap nhan 3 thuat toan HMAC nay (chan "none" va moi thuat toan khac).
HMAC_ALGS = {"HS256": hashlib.sha256, "HS384": hashlib.sha384, "HS512": hashlib.sha512}


def verify_jwt(token):
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        digest = HMAC_ALGS.get(json.loads(_b64url_decode(header_b64)).get("alg"))
        if digest is None:
            return None
        expected = hmac.new(JWT_SECRET, f"{header_b64}.{payload_b64}".encode(), digest).digest()
        if not hmac.compare_digest(expected, _b64url_decode(sig_b64)):
            return None
        payload = json.loads(_b64url_decode(payload_b64))
        if payload.get("exp") and payload["exp"] < time.time():
            return None
        return payload
    except Exception:
        return None


def token_payload(request: Request, tenant: str) -> dict:
    """Payload JWT da xac thuc; 401 neu thieu/sai token hoac token cua Cong ty khac."""
    auth = request.headers.get("authorization", "")
    payload = verify_jwt(auth[7:]) if auth.lower().startswith("bearer ") else None
    if payload is None:
        raise HTTPException(status_code=401, detail="Chua dang nhap hoac token khong hop le")
    if payload.get("tenant") and payload["tenant"] != tenant:
        raise HTTPException(status_code=401, detail="Token khong thuoc cong ty nay")
    return payload


def allowed_branches(request: Request, tenant: str):
    """None = cap HO (khong gioi han); list = chi cac ma chi nhanh nay."""
    payload = token_payload(request, tenant)
    if payload.get("ho") or payload.get("role") == "ADMIN":
        return None
    return list(payload.get("branches") or [])


def resolve_branch(request: Request, tenant: str, requested: str | None) -> str | None:
    """Chi nhanh se dung de loc du lieu AI:
    - Cap HO: dung dung chi nhanh duoc yeu cau (None = toan Cong ty).
    - NPP: yeu cau chi nhanh khac -> 403; khong yeu cau -> tu ep ve chi nhanh cua minh."""
    allowed = allowed_branches(request, tenant)
    if allowed is None:
        return requested or None
    if not allowed:
        raise HTTPException(status_code=403, detail="Tai khoan chua duoc gan chi nhanh nao")
    if requested:
        if requested not in allowed:
            raise HTTPException(status_code=403, detail="Khong duoc xem du lieu AI cua chi nhanh nay")
        return requested
    return allowed[0]
