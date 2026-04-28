# 🤖 Ollama Chatbot — Web App

A beautiful, fully local AI chat web app.  
**Flask backend + HTML/CSS/JS frontend. Runs in your browser. Zero cloud.**

---

## 📁 Project Structure

```
ollama_web/
├── app.py                 ← Flask backend (API + code runner)
├── requirements.txt       ← Python dependencies
├── templates/
│   └── index.html         ← Main HTML page
└── static/
    ├── css/
    │   └── style.css      ← All styles + animations
    └── js/
        └── app.js         ← All frontend logic
```

---

## ⚙️ Step 1 — Install Ollama

### Linux / macOS
```bash
curl -fsSL https://ollama.com/install.sh | sh
```

### Windows
Download from: https://ollama.com/download/windows  
Run the installer, then Ollama will be in your system tray.

---

## 🚀 Step 2 — Start Ollama

```bash
ollama serve
```

This starts Ollama on `http://localhost:11434`.  
**Keep this terminal open** while using the chatbot.

> On macOS/Windows after install, Ollama may start automatically as a tray icon.

---

## 🧠 Step 3 — Pull a Model

```bash
# Recommended (fast, 2GB)
ollama pull llama3.2

# Best for Tamil / multilingual
ollama pull qwen2.5

# Best for coding
ollama pull codellama

# Lightweight (1.6GB)
ollama pull phi3

# Other options
ollama pull mistral
ollama pull gemma2
ollama pull llama3.1
ollama pull deepseek-r1
```

Check installed models:
```bash
ollama list
```

---

## 🐍 Step 4 — Install Python Dependencies

Requires **Python 3.10+**

```bash
pip install -r requirements.txt
```

On Linux if you get a warning:
```bash
pip install -r requirements.txt --break-system-packages
```

---

## ▶️ Step 5 — Run the App

```bash
python app.py
```

Then open your browser at: **http://localhost:5000**

---

## 🖥️ Using the App

### Chat Tab
| Action | How |
|---|---|
| New chat | Click **＋** in the sidebar |
| Delete chat | Hover over a chat → click **✕** |
| Send message | Press **Enter** or click the send button |
| New line | **Shift + Enter** |
| Switch AI model | Use the dropdown at the bottom of the sidebar |
| Type in Tamil/Hindi/etc | Just type — full Unicode support |
| Use AI code in editor | Click **→ Code tab** button on any code block |

### Code Tab
| Action | How |
|---|---|
| Select language | Dropdown in the toolbar |
| Run code | Click **▶ Run** or press **Ctrl+Enter** |
| See output + timing | Right pane |
| Copy code | **📋** icon button |
| Clear all | **🗑** icon button |

---

## 🌍 Supported Languages (Chat input/output)

Type in ANY Unicode language — Tamil (தமிழ்), Hindi (हिंदी),  
Arabic (العربية), Chinese (中文), Japanese (日本語), French, German, etc.

Best models for non-English:
- `qwen2.5` — Asian languages, Arabic
- `mistral` — European languages
- `llama3.2` — General multilingual

---

## ⚙️ Supported Code Languages (Code Executor)

Python, JavaScript, TypeScript, C, C++, Java, Go, Rust, Ruby, PHP,  
Bash, Perl, Lua, Swift, Kotlin, R, Haskell, Scala

The runtime for each language must be installed on your machine.

---

## 💾 Data Storage

All conversations are saved locally at:
- **Linux/macOS:** `~/.ollama_chatbot/chats.json`
- **Windows:** `C:\Users\<you>\.ollama_chatbot\chats.json`

---

## ❓ Troubleshooting

### Red dot — "Ollama not running"
```bash
ollama serve        # start ollama
ollama pull llama3.2  # pull a model if you haven't
```

### "Module not found: flask"
```bash
pip install flask requests
```

### Port 5000 already in use
Edit the last line of `app.py`:
```python
app.run(debug=False, port=5001)   # change to any free port
```

### Code runner says "not found"
The language runtime needs to be installed:
```bash
# Python
sudo apt install python3    # Linux
# Node.js (JavaScript)
sudo apt install nodejs
# Java
sudo apt install default-jdk
# Go
sudo apt install golang
```

---

## 📜 License
MIT — free to use and modify.
