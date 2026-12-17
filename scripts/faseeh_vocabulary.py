"""Generate Faseeh-only vocabulary recordings; resume without recharging existing clips."""
import concurrent.futures as cf
import hashlib
import json
import os
import pathlib
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEST = ROOT / "audio" / "faseeh-vocab"
VOICE = "pD9Ai01o95zAKpM5cvA9"
MODEL = "eleven_v4"
SETTINGS = {"stability": 0.65, "similarity_boost": 0.75}
CREDIT_CAP = 25000
DEADLINE = time.monotonic() + 64 * 60
LOCK = threading.Lock()
STOP = threading.Event()
SPENT = 0
RESERVED = 0
ATTEMPTS = 0
STOP_REASON = ""
KEY = os.environ.get("ELEVENLABS_API_KEY", "")

def atomic(path, content):
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_bytes(content)
    temp.replace(path)

def dump(path, value):
    atomic(path, (json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))

def signature(target):
    return hashlib.sha256(json.dumps(
        [VOICE, MODEL, SETTINGS, target["spoken"], "mp3-24k-mono-64k-v1"],
        ensure_ascii=False, sort_keys=True).encode()).hexdigest()

def limit(reason):
    global STOP_REASON
    with LOCK:
        if not STOP_REASON:
            STOP_REASON = reason
        STOP.set()

def reserve(amount):
    global RESERVED, ATTEMPTS, STOP_REASON
    with LOCK:
        if STOP.is_set():
            return False
        if time.monotonic() >= DEADLINE:
            STOP_REASON = "Time safety limit reached; resume in a later run."
            STOP.set()
            return False
        if SPENT + RESERVED + amount > CREDIT_CAP:
            STOP_REASON = "Credit safety limit reached; no more API requests."
            STOP.set()
            return False
        RESERVED += amount
        ATTEMPTS += 1
        return True

def settle(reserved, charge):
    global SPENT, RESERVED
    with LOCK:
        RESERVED -= reserved
        SPENT += charge

def encode(data, target):
    # The passive player intentionally uses 24 kHz MPEG-2 mono frames.
    # Preserve pronunciation while converting the API MP3 to that format.
    proc = subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", "pipe:0",
        "-vn", "-ar", "24000", "-ac", "1", "-codec:a", "libmp3lame",
        "-b:a", "64k", "-f", "mp3", "pipe:1"
    ], input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30, check=True)
    if len(proc.stdout) < 100 or not (proc.stdout.startswith(b"ID3") or
        (proc.stdout[0] == 255 and proc.stdout[1] & 0xE0 == 0xE0)):
        raise ValueError("Invalid converted MP3")
    path = DEST / (target["id"] + ".mp3")
    atomic(path, proc.stdout)
    try:
        info = json.loads(subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries",
            "stream=sample_rate,channels:format=duration", "-of", "json", str(path)
        ], timeout=15))
        if info["streams"][0]["sample_rate"] != "24000" or info["streams"][0]["channels"] != 1:
            raise ValueError("Unexpected MP3 format")
        seconds = float(info["format"]["duration"])
        if not 0.12 <= seconds <= 25:
            raise ValueError("Unexpected clip duration")
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return path, round(seconds, 3), hashlib.sha256(proc.stdout).hexdigest()

def generate(target):
    if STOP.is_set():
        return None, "Stopped"
    spoken = target["spoken"]
    # Reserve all raw input characters before calling the API, even though
    # the test showed that actual character-cost excludes some marks.
    estimated = len(spoken)
    payload = {"text": spoken, "model_id": MODEL, "language_code": "ar",
               "voice_settings": SETTINGS}
    for attempt in range(4):
        if not reserve(estimated):
            return None, "Stopped"
        request = urllib.request.Request(
            "https://api.elevenlabs.io/v1/text-to-speech/" + VOICE +
            "?output_format=mp3_44100_128",
            data=json.dumps(payload, ensure_ascii=False).encode(),
            headers={"xi-api-key": KEY, "Content-Type": "application/json",
                     "Accept": "audio/mpeg"}, method="POST")
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                data = response.read()
                reported = response.headers.get("character-cost")
            charge = int(reported) if reported and reported.isdigit() else estimated
            settle(estimated, charge)
            break
        except urllib.error.HTTPError as error:
            # A rejected 429 does not produce a recording; bounded backoff.
            if error.code == 429:
                settle(estimated, 0)
                try:
                    delay = min(45, max(3, int(error.headers.get("Retry-After", "6"))))
                except ValueError:
                    delay = 6
                if attempt < 3:
                    time.sleep(delay * (attempt + 1))
                    continue
                limit("Repeated rate-limit responses; resume later.")
                return None, "Rate limited"
            # Conservatively count a failed request at raw length where
            # billing is uncertain, and stop on account/authorization errors.
            settle(estimated, estimated)
            if error.code in (401, 402, 403):
                limit("API key, credit limit, or subscription blocked the request.")
            return None, "HTTP " + str(error.code)
        except (urllib.error.URLError, TimeoutError):
            settle(estimated, estimated)
            return None, "Network error; no automatic retry to avoid extra charges"
    try:
        path, seconds, digest = encode(data, target)
    except Exception as error:
        return None, "Audio conversion/validation: " + type(error).__name__
    return {"ar": target["ar"], "spoken": spoken, "file": path.name,
            "signature": signature(target), "seconds": seconds,
            "sha256": digest, "characterCost": charge}, None

def save(plan, records, failures):
    valid = {entry["id"]:records[entry["id"]] for entry in plan["entries"]
             if entry["id"] in records}
    audio = {r["ar"]: "./audio/faseeh-vocab/" + r["file"] + "?v=" +
             r["signature"][:12] for r in valid.values()}
    links = {id: [key for key in keys if key in audio]
             for id,keys in plan["cardKeys"].items()}
    links = {id:keys for id,keys in links.items() if keys}
    dump(DEST / "manifest.json", {"version":1,"voiceId":VOICE,"model":MODEL,
         "settings":SETTINGS,"creditCap":CREDIT_CAP,"accountedCost":SPENT,
         "requestAttempts":ATTEMPTS,"records":valid})
    mapping = ("/* Faseeh Arabic vocabulary audio. No legacy or excluded-collection fallback. */\n"
        + "window.MOSA_FASEEH_CARD_KEYS=" + json.dumps(links,ensure_ascii=False,separators=(",",":")) + ";\n"
        + "window.MOSA_FASEEH_AUDIO=" + json.dumps(audio,ensure_ascii=False,separators=(",",":")) + ";\n")
    atomic(ROOT / "faseeh-vocab-audio.js",mapping.encode())
    summary = {"voice":"Faseeh","model":MODEL,"cards":plan["cardCount"],
        "collections":plan["collections"],"excluded":plan["excluded"],"targets":len(plan["entries"]),
        "completed":len(valid),"remaining":len(plan["entries"])-len(valid),
        "accountedCost":SPENT,"creditCap":CREDIT_CAP,"requestAttempts":ATTEMPTS,
        "stopReason":STOP_REASON,"failed":failures}
    dump(DEST / "summary.json",summary)
    print(f"Coverage {len(valid)}/{len(plan['entries'])}, accounted cost {SPENT}",flush=True)

def main():
    global SPENT, ATTEMPTS
    if not KEY:
        raise ValueError("Missing ELEVENLABS_API_KEY repository secret")
    plan = json.loads((ROOT / "faseeh-vocab-targets.json").read_text())
    if (plan.get("version") != 2 or set(plan["excluded"]) != {"dli-basic","mosa-modules"}
        or plan.get("filters") != {"verbFamilies":["original"],"brokenPlurals":["source"]}
        or plan.get("cardCount") != 2688 or len(plan["entries"]) != 2637
        or len(plan.get("cardKeys", {})) != 2688):
        raise ValueError("Scope validation failed")
    DEST.mkdir(parents=True,exist_ok=True)
    previous = {}
    manifest_path = DEST / "manifest.json"
    if manifest_path.exists():
        old = json.loads(manifest_path.read_text())
        if old["voiceId"] != VOICE or old["model"] != MODEL:
            raise ValueError("Existing manifest voice/model mismatch")
        SPENT, ATTEMPTS = old["accountedCost"], old["requestAttempts"]
        previous=old["records"]
    records={}
    for target in plan["entries"]:
        row=previous.get(target["id"])
        clip=DEST/(target["id"]+".mp3")
        if row and row["signature"]==signature(target) and clip.is_file() and hashlib.sha256(clip.read_bytes()).hexdigest()==row["sha256"]:
            records[target["id"]]=row
    failures={}
    pending=[t for t in plan["entries"] if t["id"] not in records]
    print(f"{len(pending)} pending, {len(records)} verified cached. Voice {VOICE}, model {MODEL}.",flush=True)
    save(plan,records,failures)
    # Keep the queue small; checkpoints are written every 20 completed jobs.
    iterator=iter(pending)
    with cf.ThreadPoolExecutor(max_workers=3) as executor:
        active={}
        def fill():
            while len(active)<3 and not STOP.is_set():
                target=next(iterator,None)
                if target is None:return
                active[executor.submit(generate,target)]=target
        fill()
        completed=0
        while active:
            done,_=cf.wait(active,return_when=cf.FIRST_COMPLETED)
            for future in done:
                target=active.pop(future)
                try:
                    record,error=future.result()
                    if record: records[target["id"]]=record
                    elif error!="Stopped":failures[target["id"]]=error
                except Exception as error:
                    failures[target["id"]]=type(error).__name__
                completed+=1
            if completed%20==0 or not active or STOP.is_set():
                save(plan,records,failures)
            fill()
    save(plan,records,failures)
    # Remove orphan clips of now-unmapped readings from this new directory only.
    wanted={r["file"] for r in records.values()}
    for clip in DEST.glob("fv-*.mp3"):
        if clip.name not in wanted:clip.unlink()
    if len(records)!=len(plan["entries"]):
        raise ValueError("Partial generation saved. Re-run workflow to continue.")
    print("PASS: complete Faseeh vocabulary coverage",flush=True)

if __name__=="__main__":
    try: main()
    except Exception as error:
        print(str(error) if isinstance(error,ValueError) else type(error).__name__,flush=True)
        sys.exit(1)
