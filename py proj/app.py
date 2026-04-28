"""
app.py  —  Flask backend for Ollama Chatbot
Run:  python app.py
Opens: http://localhost:5000
"""

from flask import Flask, render_template, request, jsonify, Response, stream_with_context
import requests
import json
import uuid
import os
import subprocess
import tempfile
import time
import re
from datetime import datetime
from pathlib import Path
import sys

app = Flask(__name__)

OLLAMA_URL = "http://127.0.0.1:11434"
DATA_DIR   = Path.home() / ".ollama_chatbot"
CHATS_FILE = DATA_DIR / "chats.json"
DATA_DIR.mkdir(exist_ok=True)

# ── Chat Storage ──────────────────────────────────────────

def load_chats():
    if CHATS_FILE.exists():
        try:
            return json.loads(CHATS_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"chats": []}

def save_chats(data):
    CHATS_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

# ── Routes ────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")

# ── Chat API ──────────────────────────────────────────────

@app.route("/api/chats", methods=["GET"])
def get_chats():
    data = load_chats()
    return jsonify(data["chats"])

@app.route("/api/chats", methods=["POST"])
def new_chat():
    data = load_chats()
    cid  = str(uuid.uuid4())
    chat = {
        "id":       cid,
        "title":    "New Chat",
        "created":  datetime.now().isoformat(),
        "messages": []
    }
    data["chats"].insert(0, chat)
    save_chats(data)
    return jsonify(chat)

@app.route("/api/chats/<chat_id>", methods=["GET"])
def get_chat(chat_id):
    data = load_chats()
    for c in data["chats"]:
        if c["id"] == chat_id:
            return jsonify(c)
    return jsonify({"error": "Not found"}), 404

@app.route("/api/chats/<chat_id>", methods=["DELETE"])
def delete_chat(chat_id):
    data = load_chats()
    data["chats"] = [c for c in data["chats"] if c["id"] != chat_id]
    save_chats(data)
    return jsonify({"ok": True})

@app.route("/api/chats/<chat_id>/rename", methods=["POST"])
def rename_chat(chat_id):
    title = request.json.get("title", "Untitled")
    data  = load_chats()
    for c in data["chats"]:
        if c["id"] == chat_id:
            c["title"] = title
            break
    save_chats(data)
    return jsonify({"ok": True})

@app.route("/api/chats/<chat_id>/message", methods=["POST"])
def send_message(chat_id):
    body    = request.json
    content = body.get("content", "").strip()
    model   = body.get("model", "llama3")

    if not content:
        return jsonify({"error": "Empty message"}), 400

    data = load_chats()
    chat = next((c for c in data["chats"] if c["id"] == chat_id), None)
    if not chat:
        return jsonify({"error": "Chat not found"}), 404

    ts = datetime.now().strftime("%H:%M")
    chat["messages"].append({"role": "user", "content": content, "timestamp": ts})

    # Auto title
    if len(chat["messages"]) == 1:
        chat["title"] = content[:35] + ("…" if len(content) > 35 else "")

    save_chats(data)

    # Build message history for Ollama
    messages = [{"role": "system", "content": "You are a precise and helpful AI assistant. Provide medium-length answers that are highly accurate and right to the point. Give exactly one answer without providing unnecessary alternative options or rambling."}]
    messages.extend([{"role": m["role"], "content": m["content"]} for m in chat["messages"]])

    def generate():
        try:
            resp = requests.post(
                f"{OLLAMA_URL}/api/chat",
                json={
                    "model": model,
                    "messages": messages,
                    "stream": True,
                    "options": {"temperature": 0.3}
                },
                stream=True, timeout=120
            )
            full_reply = ""
            for line in resp.iter_lines():
                if line:
                    chunk = json.loads(line)
                    token = chunk.get("message", {}).get("content", "")
                    if token:
                        full_reply += token
                        yield f"data: {json.dumps({'token': token})}\n\n"
                    if chunk.get("done"):
                        # Save assistant reply
                        data2 = load_chats()
                        chat2 = next((c for c in data2["chats"] if c["id"] == chat_id), None)
                        if chat2:
                            chat2["messages"].append({
                                "role":      "assistant",
                                "content":   full_reply,
                                "timestamp": datetime.now().strftime("%H:%M")
                            })
                            save_chats(data2)
                        yield f"data: {json.dumps({'done': True, 'title': chat['title']})}\n\n"
        except requests.exceptions.ConnectionError:
            yield f"data: {json.dumps({'error': 'Cannot connect to Ollama. Run: ollama serve'})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return Response(stream_with_context(generate()), mimetype="text/event-stream")

# ── Ollama Status ─────────────────────────────────────────

@app.route("/api/models")
def get_models():
    try:
        r = requests.get(f"{OLLAMA_URL}/api/tags", timeout=3)
        if r.status_code == 200:
            models = [m["name"] for m in r.json().get("models", [])]
            return jsonify({"ok": True, "models": models})
    except Exception:
        pass
    return jsonify({"ok": False, "models": []})

# ── Code Execution ────────────────────────────────────────

LANG_CONFIG = {
    "python":     {"ext": ".py",    "run": [sys.executable, "{file}"]},
    "c":          {"ext": ".c",     "compile": ["gcc", "{file}", "-o", "{out}", "-lm"], "run": ["{out}"]},
    "cpp":        {"ext": ".cpp",   "compile": ["g++", "{file}", "-o", "{out}"],        "run": ["{out}"]},
    "java":       {"ext": ".java",  "compile": ["javac", "{file}"],
                   "run": ["java", "-cp", "{dir}", "{classname}"]},
}

def sub(tmpl, file="", out="", dir="", classname=""):
    return [t.replace("{file}", file).replace("{out}", out)
             .replace("{dir}", dir).replace("{classname}", classname)
            for t in tmpl]

@app.route("/api/run", methods=["POST"])
def run_code():
    body = request.json
    code = body.get("code", "").strip()
    lang = body.get("language", "python").lower()

    if not code:
        return jsonify({"error": "No code provided"}), 400

    cfg = LANG_CONFIG.get(lang)
    if not cfg:
        return jsonify({"error": f"Language '{lang}' not supported"}), 400

    tmpdir = tempfile.mkdtemp()
    ext    = cfg["ext"]
    compile_out = ""

    # Java: file must match class name
    if lang == "java":
        m = re.search(r"public\s+class\s+(\w+)", code)
        classname = m.group(1) if m else "Main"
        filepath  = os.path.join(tmpdir, f"{classname}.java")
    else:
        classname = ""
        fd, filepath = tempfile.mkstemp(suffix=ext, dir=tmpdir)
        os.close(fd)

    with open(filepath, "w", encoding="utf-8") as f:
        f.write(code)

    out_path = os.path.join(tmpdir, "prog_out")
    if os.name == "nt" and lang in ["c", "cpp"]:
        out_path += ".exe"

    # Compile step
    if "compile" in cfg:
        cmd = sub(cfg["compile"], file=filepath, out=out_path, dir=tmpdir, classname=classname)
        try:
            cp = subprocess.run(cmd, capture_output=True, text=True, timeout=30, cwd=tmpdir)
            compile_out = (cp.stdout + cp.stderr).strip()
            if cp.returncode != 0:
                return jsonify({
                    "stdout": "", "stderr": cp.stderr,
                    "compile_output": compile_out,
                    "returncode": cp.returncode, "runtime_ms": 0
                })
        except FileNotFoundError:
            return jsonify({"error": f"Compiler '{cmd[0]}' not found"}), 400

    # Run step
    run_cmd = sub(cfg["run"], file=filepath, out=out_path, dir=tmpdir, classname=classname)
    t0 = time.perf_counter()
    try:
        rp = subprocess.run(run_cmd, capture_output=True, text=True, timeout=30, cwd=tmpdir)
        elapsed = int((time.perf_counter() - t0) * 1000)
        return jsonify({
            "stdout":         rp.stdout,
            "stderr":         rp.stderr,
            "compile_output": compile_out,
            "returncode":     rp.returncode,
            "runtime_ms":     elapsed
        })
    except subprocess.TimeoutExpired:
        return jsonify({"stdout": "", "stderr": "Timed out (30s)", "returncode": -1, "runtime_ms": 30000})
    except FileNotFoundError:
        return jsonify({"error": f"Runtime '{run_cmd[0]}' not found. Is it installed?"}), 400


if __name__ == "__main__":
    print("\n[Nexa Chatbot] - http://localhost:5000\n")
    app.run(debug=False, port=5000, threaded=True)
