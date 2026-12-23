"""Optional local workout inbox and Pydantic description parser."""
import asyncio
import csv
import io
import json
import os
import re
import uuid
import zipfile
from contextlib import asynccontextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel, Field

INBOX = Path(os.environ.get("LIFTLOG_INBOX", "zepp-inbox"))
STATE = Path(os.environ.get("LIFTLOG_STATE", ".liftlog-inbox-state.json"))


class ExerciseBlock(BaseModel):
    exercise: str
    minutes: float = Field(default=0, ge=0)
    reps: int = Field(default=0, ge=0)
    weight: float = Field(default=0, ge=0)
    sets: int = Field(default=1, ge=0)


class Workout(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    date: str = Field(default_factory=lambda: date.today().isoformat())
    title: str
    type: Literal["Circuit", "Intervals", "Strength"]
    minutes: float = Field(ge=0)
    rounds: int = Field(default=1, ge=1)
    blocks: list[ExerciseBlock]
    notes: str = ""
    source: str = "Zepp"
    importKey: str | None = None


class Description(BaseModel):
    text: str = Field(max_length=10000)


class Receipt(BaseModel):
    receipt: list[str]


def parse_description(text: str) -> Workout:
    lower = text.lower()
    duration = re.search(r"(\d+(?:\.\d+)?)\s*(?:min(?:ute)?s?|m\b)", lower)
    rounds_match = re.search(r"(\d+)\s*(?:rounds?|times)", lower)
    block_match = re.search(r"(\d+)\s*(?:min(?:ute)?s?|m\b)\s*(?:each|per|on)", lower)
    kind = ("Circuit" if re.search(r"circuit|rounds?|crossfit", lower)
            else "Intervals" if re.search(r"interval|timer|minutes? (?:of|each)|then", lower)
            else "Strength")
    names = ["romanian deadlift", "back squat", "front squat", "bench press",
             "shoulder press", "pull-up", "pullups", "pull ups", "deadlift",
             "squat", "burpees", "wall balls", "box jumps", "kettlebell swings",
             "row", "bike", "thrusters", "sit-ups", "lunges", "dips"]
    found, occupied = [], []
    for name in names:
        index = lower.find(name)
        while index >= 0 and any(a <= index < b for a, b in occupied):
            index = lower.find(name, index + 1)
        if index >= 0:
            occupied.append((index, index + len(name)))
            found.append((index, name))
    found.sort()
    rounds = max(1, int(rounds_match.group(1))) if rounds_match else 1
    minutes = float(duration.group(1)) if duration else 0
    if kind == "Circuit" and "repeat" in lower:
        minutes *= rounds
    per_block = (float(block_match.group(1)) if block_match else
                 round(minutes / len(found)) if kind == "Intervals" and found else 0)
    blocks = [ExerciseBlock(exercise="Pull-up" if n in ("pullups", "pull ups") else n.title(),
                            minutes=per_block) for _, n in found]
    return Workout(title={"Circuit": "Training circuit", "Intervals": "Timed intervals",
                          "Strength": "Strength session"}[kind], type=kind, minutes=minutes,
                   rounds=rounds, blocks=blocks, notes=text, source="Manual")


def read_state():
    try:
        return json.loads(STATE.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return {"pending": {}, "accepted": []}


def write_state(state):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE.with_suffix(STATE.suffix + ".tmp")
    tmp.write_text(json.dumps(state), encoding="utf-8")
    tmp.replace(STATE)


def records(value, depth=0):
    if depth > 5:
        return
    if isinstance(value, list):
        for item in value:
            yield from records(item, depth + 1)
    elif isinstance(value, dict):
        yield value
        for item in value.values():
            if isinstance(item, (list, dict)):
                yield from records(item, depth + 1)


def normalize(record):
    obj = {re.sub(r"[^a-z0-9]", "", str(k).lower()): v for k, v in record.items()}
    def pick(*keys):
        return next((obj[k] for k in keys if obj.get(k) not in (None, "")), None)
    raw = pick("starttime", "startdate", "starttimestamp", "timestamp", "workoutdate", "date")
    try:
        if isinstance(raw, (int, float)) or str(raw).isdigit() and len(str(raw)) in (10, 13):
            n = float(raw)
            day = datetime.fromtimestamp(n / 1000 if n >= 1e12 else n).date().isoformat()
        else:
            day = datetime.fromisoformat(str(raw).replace("Z", "+00:00")).date().isoformat()
        mins = float(pick("durationminutes", "minutes", "durationmin", "totalminutes") or 0)
        secs = float(pick("durationseconds", "durationsec", "seconds", "elapsedseconds", "sporttimes") or 0)
        mins = mins or round(secs / 60, 2)
        if mins <= 0:
            return None
    except (ValueError, TypeError, OverflowError, OSError):
        return None
    raw_title = pick("title", "name", "workoutname", "sportname", "activitytype", "sporttype", "type")
    title = f"Zepp sport {raw_title}" if "sporttimes" in obj and raw_title is not None else str(raw_title or "Zepp workout")
    kind = "Circuit" if re.search(r"circuit|crossfit", title, re.I) else "Intervals" if re.search("interval", title, re.I) else "Strength"
    key = f"{raw if 'sporttimes' in obj else day}|{title}|{mins:g}"
    return Workout(date=day, title=title, type=kind, minutes=mins,
                   blocks=[ExerciseBlock(exercise=title)], importKey=key)


def scan_inbox():
    state = read_state()
    accepted = set(state.get("accepted", []))
    pending = state.setdefault("pending", {})
    if not INBOX.exists():
        return state
    for path in INBOX.iterdir():
        if not path.is_file() or path.stat().st_size > 50 * 1024 * 1024:
            continue
        try:
            if path.suffix.lower() == ".zip":
                with zipfile.ZipFile(path) as archive:
                    contents = [(i.filename, archive.read(i).decode("utf-8-sig")) for i in archive.infolist()
                                if i.filename.lower().endswith((".csv", ".json")) and i.file_size < 40 * 1024 * 1024]
            elif path.suffix.lower() in (".csv", ".json"):
                contents = [(path.name, path.read_text(encoding="utf-8-sig"))]
            else:
                continue
            for name, content in contents:
                data = list(csv.DictReader(io.StringIO(content))) if name.lower().endswith(".csv") else json.loads(content)
                for rec in records(data):
                    w = normalize(rec)
                    if w and w.importKey not in accepted:
                        pending.setdefault(w.importKey, w.model_dump())
        except (ValueError, OSError, UnicodeError, zipfile.BadZipFile, RuntimeError):
            continue
    write_state(state)
    return state


async def daily_scan():
    while True:
        await asyncio.to_thread(scan_inbox)
        await asyncio.sleep(24 * 60 * 60)


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(daily_scan())
    yield
    task.cancel()


app = FastAPI(lifespan=lifespan)


@app.post("/api/parse", response_model=Workout)
def parse(body: Description):
    return parse_description(body.text)


@app.get("/api/inbox")
def inbox():
    state = scan_inbox()
    return {"workouts": list(state["pending"].values()), "receipt": list(state["pending"].keys())}


@app.post("/api/inbox/ack")
def acknowledge(body: Receipt):
    state = read_state()
    keys = body.receipt
    if isinstance(keys, list):
        state["accepted"] = list(set(state.get("accepted", [])) | {k for k in keys if k in state["pending"]})
        for key in keys:
            state["pending"].pop(key, None)
        write_state(state)
    return {"ok": True}
