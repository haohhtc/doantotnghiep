# Microservice: moi service Python tu DANG KY vao Service Registry (Eureka - discovery-server, cong
# 8761) luc khoi dong va HUY dang ky luc tat. API Gateway (cong 8000) tra cuu theo TEN service
# (lb://ai-forecasting ...) nen khong phai hardcode host:port cua tung service.
#
# Tu goi REST API cua Eureka (khong dung thu vien py-eureka-client): thu vien do sau 1 lan dang ky
# loi ("Will try in next heartbeat") thi luong heartbeat dung han -> Registry khoi dong lai hoac len
# cham hon service la service bien mat vinh vien khoi Gateway. Vong lap duoi day:
#   - chua dang ky / Registry tra 404 cho heartbeat (Registry vua khoi dong lai, mat trang thai)
#     -> dang ky lai;
#   - loi mang (Registry dang tat) -> bo qua, thu lai o chu ky sau.
#
# Registry chua chay -> service VAN hoat dong binh thuong (chi log canh bao), de chay le tung
# service luc dev. Tat han: EUREKA_ENABLED=false.
#
# Bien moi truong:
#   EUREKA_SERVER_URL  dia chi Registry (mac dinh http://localhost:8761/eureka)
#   SERVICE_HOST       host ma Gateway dung de goi service nay (Docker: tu lay IP container; dev: 127.0.0.1)
#   SERVICE_PORT       cong service dang lang nghe (mac dinh: cong chuan cua tung service)
import asyncio
import json
import logging
import os
import socket
import urllib.error
import urllib.request

log = logging.getLogger("discovery")

HEARTBEAT_SECS = 5
LEASE_SECS = 15


def _resolve_host() -> str:
    if os.getenv("SERVICE_HOST"):
        return os.getenv("SERVICE_HOST")
    if os.path.exists("/.dockerenv"):
        # Docker: dang ky bang IP container (Gateway goi duoc trong cung network).
        return socket.gethostbyname(socket.gethostname())
    return "127.0.0.1"


def _http(method: str, url: str, body: dict | None = None) -> int:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method,
                                 headers={"Content-Type": "application/json", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


def register_with_eureka(app, service_name: str, default_port: int):
    if os.getenv("EUREKA_ENABLED", "true").lower() in ("false", "0", "no"):
        return

    server = os.getenv("EUREKA_SERVER_URL", "http://localhost:8761/eureka").rstrip("/")
    app_id = service_name.upper()
    port = int(os.getenv("SERVICE_PORT", default_port))

    def _instance(host: str) -> dict:
        ip = host if host[0].isdigit() else socket.gethostbyname(host)
        return {"instance": {
            "instanceId": f"{host}:{service_name}:{port}",
            "hostName": host,
            "app": app_id,
            "ipAddr": ip,
            "status": "UP",
            "port": {"$": port, "@enabled": "true"},
            "securePort": {"$": 443, "@enabled": "false"},
            "homePageUrl": f"http://{host}:{port}/",
            "statusPageUrl": f"http://{host}:{port}/docs",
            "healthCheckUrl": f"http://{host}:{port}/health",
            "vipAddress": service_name,
            "secureVipAddress": service_name,
            "dataCenterInfo": {"@class": "com.netflix.appinfo.InstanceInfo$DefaultDataCenterInfo", "name": "MyOwn"},
            "leaseInfo": {"renewalIntervalInSecs": HEARTBEAT_SECS, "durationInSecs": LEASE_SECS},
        }}

    async def _loop():
        host = _resolve_host()
        instance_id = f"{host}:{service_name}:{port}"
        registered = False
        warned = False
        while True:
            try:
                if registered:
                    code = await asyncio.to_thread(
                        _http, "PUT", f"{server}/apps/{app_id}/{instance_id}?status=UP")
                    if code == 404:  # Registry khoi dong lai -> mat dang ky
                        registered = False
                        log.warning("Registry khong con %s - dang ky lai", service_name)
                if not registered:
                    code = await asyncio.to_thread(_http, "POST", f"{server}/apps/{app_id}", _instance(host))
                    if code in (200, 204):
                        registered, warned = True, False
                        log.warning("Da dang ky %s (%s:%s) vao Service Registry", service_name, host, port)
            except Exception as e:  # Registry chua bat / dang tat - service van chay
                registered = False
                if not warned:
                    warned = True
                    log.warning("Chua ket noi duoc Service Registry (%s), se tu thu lai: %s", service_name, e)
            await asyncio.sleep(HEARTBEAT_SECS)

    @app.on_event("startup")
    async def _register():
        app.state.eureka_task = asyncio.create_task(_loop())

    @app.on_event("shutdown")
    async def _deregister():
        task = getattr(app.state, "eureka_task", None)
        if task:
            task.cancel()
        host = _resolve_host()
        try:
            await asyncio.to_thread(_http, "DELETE", f"{server}/apps/{app_id}/{host}:{service_name}:{port}")
        except Exception:
            pass
