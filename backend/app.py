import asyncio
import json
import os
import signal
import sqlite3
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import (
    FastAPI,
    HTTPException,
    Path,
    Query,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .laptop import local_only, sample_laptop
from .models import Config, Experiment, Snapshot
from .reports import export

origin = os.getenv("NETCHAOS_ORIGIN", "http://localhost:5173")
active = ("running", "paused")


class Service:
    def __init__(self):
        self.db = sqlite3.connect(os.getenv("NETCHAOS_DB", "netchaos.sqlite"))
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
  CREATE TABLE IF NOT EXISTS experiments(id INTEGER PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, status TEXT,config TEXT,result TEXT);
  CREATE TABLE IF NOT EXISTS profiles(name TEXT PRIMARY KEY,config TEXT);
  UPDATE experiments SET status='failed' WHERE status IN ('running','paused');
  """)
        self.proc = None
        self.task = None
        self.lock = asyncio.Lock()

    def write(self, sql, *args):
        with self.db:
            return self.db.execute(sql, args).lastrowid

    def row(self, r):
        return dict(
            dict(r),
            config=json.loads(r["config"]),
            result=json.loads(r["result"]) if r["result"] else None,
        )

    def get(self, id):
        r = self.db.execute("SELECT * FROM experiments WHERE id=?", (id,)).fetchone()
        if not r:
            raise HTTPException(404, "Experiment not found")
        return self.row(r)

    def status(self, id, state):
        self.write("UPDATE experiments SET status=? WHERE id=?", state, id)

    async def monitor(self, id, p):
        final = "failed"
        try:
            async for line in p.stdout:
                data = Snapshot.model_validate_json(line)
                self.write(
                    "UPDATE experiments SET result=? WHERE id=?",
                    data.model_dump_json(),
                    id,
                )
                final = data.status
            if await p.wait() != 0 or final != "completed":
                final = "failed"
        except (OSError, ValueError, sqlite3.Error):
            final = "failed"
            if p.returncode is None:
                p.kill()
            await p.wait()
        finally:
            if self.get(id)["status"] in active:
                self.status(id, final)
            self.proc = None

    async def shutdown(self):
        p = self.proc
        if p:
            if p.returncode is None:
                p.terminate()
                p.send_signal(signal.SIGCONT)
            try:
                await asyncio.wait_for(asyncio.shield(self.task), 2)
            except TimeoutError:
                p.kill()
                await self.task


@asynccontextmanager
async def lifespan(app):
    global service
    service = Service()
    try:
        yield
    finally:
        await service.shutdown()
        service.db.close()


app = FastAPI(title="NetChaos", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(RequestValidationError)
async def invalid_input(request, exc):
    return JSONResponse(
        status_code=422,
        content={
            "detail": [{k: e[k] for k in ("loc", "msg", "type")} for e in exc.errors()]
        },
    )


@app.middleware("http")
async def restrict_origin(request, call_next):
    if (
        request.method in ("POST", "PUT", "DELETE")
        and request.headers.get("origin", origin) != origin
    ):
        return JSONResponse(status_code=403, content={"detail": "Origin not allowed"})
    return await call_next(request)


ID = Annotated[int, Path(gt=0, le=9223372036854775807)]
Name = Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]{1,64}$")]


@app.post("/experiments", status_code=201, response_model=Experiment)
async def create(config: Config):
    return service.get(
        service.write(
            "INSERT INTO experiments(status,config) VALUES('created',?)",
            config.model_dump_json(),
        )
    )


@app.get("/experiments", response_model=list[Experiment])
async def history(
    limit: int = Query(25, ge=1, le=100), offset: int = Query(0, ge=0, le=2147483647)
):
    return [
        service.row(r)
        for r in service.db.execute(
            "SELECT * FROM experiments ORDER BY id DESC LIMIT ? OFFSET ?",
            (limit, offset),
        )
    ]


@app.get("/experiments/{id}", response_model=Experiment)
async def detail(id: ID):
    return service.get(id)


@app.post("/experiments/{id}/{action}", response_model=Experiment)
async def control(
    id: ID, action: Literal["start", "pause", "resume", "stop", "cancel"]
):
    async with service.lock:
        row = service.get(id)
        state = row["status"]
        if action == "start" and state == "created" and not service.proc:
            try:
                p = await asyncio.create_subprocess_exec(
                    os.getenv("NETCHAOS_ENGINE", "build/chaos_emulator"),
                    "--simulate",
                    "--paced",
                    "--config",
                    "-",
                    stdin=asyncio.subprocess.PIPE,
                    stdout=asyncio.subprocess.PIPE,
                )
            except OSError:
                service.status(id, "failed")
                raise HTTPException(503, "Simulation engine unavailable")
            service.proc = p
            service.status(id, "running")
            service.task = asyncio.create_task(service.monitor(id, p))
            p.stdin.write(json.dumps(row["config"]).encode())
            p.stdin.close()
        elif action == "cancel" and state == "created":
            service.status(id, "cancelled")
        elif state in active and action in ("stop", "cancel"):
            service.status(id, "stopped" if action == "stop" else "cancelled")
            await service.shutdown()
        elif (
            (action, state) in [("pause", "running"), ("resume", "paused")]
            and service.proc
            and service.proc.returncode is None
        ):
            service.proc.send_signal(
                signal.SIGSTOP if action == "pause" else signal.SIGCONT
            )
            service.status(id, "paused" if action == "pause" else "running")
        else:
            raise HTTPException(409, "Invalid transition or engine busy")
        return service.get(id)


@app.websocket("/ws/{id}")
async def stream(ws: WebSocket, id: ID):
    if ws.headers.get("origin", origin) != origin:
        await ws.close(code=1008)
        return
    await ws.accept()
    try:
        previous = None
        while True:
            try:
                row = service.get(id)
            except HTTPException:
                await ws.close(code=4404)
                return
            if row != previous:
                await ws.send_json(row)
            previous = row
            if row["status"] not in (*active, "created"):
                await ws.close()
                return
            try:
                if (await asyncio.wait_for(ws.receive(), 0.1))[
                    "type"
                ] == "websocket.disconnect":
                    return
            except TimeoutError:
                pass
    except WebSocketDisconnect:
        pass


@app.get("/profiles", response_model=dict[str, Config])
async def profiles(
    limit: int = Query(100, ge=1, le=100), offset: int = Query(0, ge=0, le=2147483647)
):
    return {
        r[0]: json.loads(r[1])
        for r in service.db.execute(
            "SELECT * FROM profiles ORDER BY name LIMIT ? OFFSET ?", (limit, offset)
        )
    }


@app.put("/profiles/{name}", response_model=Config)
async def save(name: Name, config: Config):
    service.write(
        "INSERT OR REPLACE INTO profiles VALUES(?,?)", name, config.model_dump_json()
    )
    return config


@app.delete("/profiles/{name}", status_code=204)
async def delete(name: Name):
    if not service.db.execute(
        "SELECT 1 FROM profiles WHERE name=?", (name,)
    ).fetchone():
        raise HTTPException(404, "Profile not found")
    service.write("DELETE FROM profiles WHERE name=?", name)


@app.get("/compare", response_model=list[Experiment])
async def compare(
    left: int = Query(gt=0, le=9223372036854775807),
    right: int = Query(gt=0, le=9223372036854775807),
):
    return [service.get(left), service.get(right)]


@app.get("/experiments/{id}/report/{fmt}", response_class=Response)
async def report(id: ID, fmt: Literal["json", "csv", "txt", "pdf"]):
    return export(service.get(id), fmt)


@app.get("/metrics", response_class=Response)
async def metrics():
    lines = ["# TYPE netchaos_experiments gauge"]
    for state, count in service.db.execute(
        "SELECT status,count(*) FROM experiments GROUP BY status"
    ):
        lines.append(f'netchaos_experiments{{status="{state}"}} {count}')
    r = service.db.execute(
        "SELECT result FROM experiments WHERE result IS NOT NULL ORDER BY status IN ('running','paused') DESC,id DESC LIMIT 1"
    ).fetchone()
    if r:
        data = json.loads(r[0])
        for k, v in data[data["phase"]].items():
            if v is not None:
                lines.append(f'netchaos_simulation_{k}{{phase="{data["phase"]}"}} {v}')
    return Response("\n".join(lines) + "\n", media_type="text/plain; version=0.0.4")


@app.get("/local/telemetry")
async def laptop_telemetry(request: Request, response: Response):
    local_only(request, origin)
    response.headers["Cache-Control"] = "no-store"
    return sample_laptop()
