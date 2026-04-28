/* ═══════════════════════════════════════════════════════
   app.js  —  Ollama Chatbot Frontend
═══════════════════════════════════════════════════════ */

// ── State ─────────────────────────────────────────────
const state = {
  activeChatId: null,
  chats: [],
  streaming: false,
  pendingDeleteId: null,
  abortController: null,
};

// ── DOM refs ──────────────────────────────────────────
const $ = id => document.getElementById(id);

const DOM = {
  chatList:       $("chat-list"),
  messages:       $("messages"),
  chatTitle:      $("chat-title"),
  userInput:      $("user-input"),
  sendBtn:        $("send-btn"),
  stopBtn:        $("stop-btn"),
  emptyState:     $("empty-state"),
  ollamaStatus:   $("ollama-status"),
  modelSelect:    $("model-select"),
  btnNewChat:     $("btn-new-chat"),
  chatSearch:     $("chat-search"),
  // Code
  codeEditor:     $("code-editor"),
  codeOutput:     $("code-output"),
  langSelect:     $("lang-select"),
  explainBtn:     $("explain-btn"),
  runBtn:         $("run-btn"),
  clearBtn:       $("clear-btn"),
  copyBtn:        $("copy-btn"),
  runtimeBadge:   $("runtime-badge"),
  editorLangBadge:$("editor-lang-badge"),
  // Overview
  codeOverview:   $("code-overview"),
  ovLang:         $("ov-lang"),
  ovLines:        $("ov-lines"),
  ovRuntime:      $("ov-runtime"),
  ovStatus:       $("ov-status"),
  // Modal
  modalOverlay:   $("modal-overlay"),
  modalCancel:    $("modal-cancel"),
  modalConfirm:   $("modal-confirm"),
};

// ══════════════════════════════════════════════════════
//   TABS
// ══════════════════════════════════════════════════════

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    tab.classList.add("active");
    const panel = document.getElementById(`tab-${tab.dataset.tab}`);
    if (panel) panel.classList.add("active");
  });
});

// ══════════════════════════════════════════════════════
//   OLLAMA STATUS
// ══════════════════════════════════════════════════════

async function checkOllama() {
  try {
    const res  = await fetch("/api/models");
    const data = await res.json();
    const dot  = DOM.ollamaStatus;
    if (data.ok) {
      dot.classList.add("ok"); dot.classList.remove("err");
      dot.querySelector(".status-text").textContent =
        `Running · ${data.models.length} model${data.models.length !== 1 ? "s" : ""}`;
      // Populate model select
      if (data.models.length > 0) {
        DOM.modelSelect.innerHTML = data.models
          .map(m => `<option value="${m}">${m}</option>`).join("");
      }
    } else {
      dot.classList.add("err"); dot.classList.remove("ok");
      dot.querySelector(".status-text").textContent = "Nexa not running";
    }
  } catch (_) {
    DOM.ollamaStatus.classList.add("err");
    DOM.ollamaStatus.querySelector(".status-text").textContent = "Nexa not running";
  }
}

// ══════════════════════════════════════════════════════
//   CHAT LIST
// ══════════════════════════════════════════════════════

async function loadChatList() {
  const res = await fetch("/api/chats");
  state.chats = await res.json();
  renderChatList();
}

function renderChatList() {
  DOM.chatList.innerHTML = "";
  const query = (DOM.chatSearch.value || "").toLowerCase();
  const filtered = state.chats.filter(c => (c.title || "New Chat").toLowerCase().includes(query));
  
  filtered.forEach((chat, i) => {
    const item = document.createElement("div");
    item.className = "chat-item" + (chat.id === state.activeChatId ? " active" : "");
    item.style.animationDelay = `${i * 0.04}s`;

    const btn = document.createElement("button");
    btn.className = "chat-item-btn";
    btn.textContent = chat.title || "New Chat";
    btn.title = chat.title;
    btn.addEventListener("click", () => selectChat(chat.id));

    const del = document.createElement("button");
    del.className = "chat-item-del";
    del.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    del.title = "Delete chat";
    del.addEventListener("click", e => { e.stopPropagation(); openDeleteModal(chat.id); });

    item.appendChild(btn);
    item.appendChild(del);
    DOM.chatList.appendChild(item);
  });
}

DOM.chatSearch.addEventListener("input", renderChatList);

// ══════════════════════════════════════════════════════
//   NEW / SELECT / DELETE CHAT
// ══════════════════════════════════════════════════════

DOM.btnNewChat.addEventListener("click", async () => {
  const res  = await fetch("/api/chats", { method: "POST" });
  const chat = await res.json();
  state.chats.unshift(chat);
  await selectChat(chat.id);
  DOM.userInput.focus();
});

async function selectChat(chatId) {
  state.activeChatId = chatId;
  renderChatList();

  const res  = await fetch(`/api/chats/${chatId}`);
  const chat = await res.json();

  DOM.chatTitle.textContent = chat.title || "New Chat";
  renderMessages(chat.messages || []);
  switchToTab("chat");
}

function switchToTab(name) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === name));
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === `tab-${name}`));
}

// ── Delete modal ──────────────────────────────────────
function openDeleteModal(chatId) {
  state.pendingDeleteId = chatId;
  DOM.modalOverlay.classList.remove("hidden");
}

DOM.modalCancel.addEventListener("click", () => {
  DOM.modalOverlay.classList.add("hidden");
  state.pendingDeleteId = null;
});

DOM.modalConfirm.addEventListener("click", async () => {
  const id = state.pendingDeleteId;
  DOM.modalOverlay.classList.add("hidden");
  if (!id) return;

  await fetch(`/api/chats/${id}`, { method: "DELETE" });
  state.chats = state.chats.filter(c => c.id !== id);

  if (state.activeChatId === id) {
    state.activeChatId = null;
    DOM.chatTitle.textContent = "Select or start a chat";
    DOM.messages.innerHTML = "";
    DOM.messages.appendChild(buildEmptyState());
  }
  renderChatList();
  showToast("Chat deleted");
});

// ══════════════════════════════════════════════════════
//   RENDER MESSAGES
// ══════════════════════════════════════════════════════

function renderMessages(messages) {
  DOM.messages.innerHTML = "";
  if (messages.length === 0) {
    DOM.messages.appendChild(buildEmptyState());
    return;
  }
  messages.forEach(m => DOM.messages.appendChild(buildBubble(m.role, m.content, m.timestamp)));
  scrollBottom();
}

function buildEmptyState() {
  const div = document.createElement("div");
  div.className = "empty-state";
  div.innerHTML = `
    <div class="empty-icon">⬡</div>
    <div class="empty-title">Local AI, zero cloud</div>
    <div class="empty-sub">Start a new chat · Type in any language</div>
    <div class="empty-langs">தமிழ் · हिंदी · العربية · 中文 · 日本語 · Français</div>
  `;
  return div;
}

function buildBubble(role, content, timestamp = "", animate = true) {
  const wrap = document.createElement("div");
  wrap.className = `message ${role}`;
  if (!animate) wrap.style.animation = "none";

  const meta = document.createElement("div");
  meta.className = "msg-meta";
  meta.textContent = `${role === "user" ? "You" : "Assistant"}${timestamp ? "  " + timestamp : ""}`;

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerHTML = formatContent(content);

  attachCodeButtons(bubble);

  wrap.appendChild(meta);
  wrap.appendChild(bubble);
  return wrap;
}

function attachCodeButtons(element) {
  element.querySelectorAll("pre code").forEach(codeEl => {
    if (codeEl.parentElement.querySelector(".code-actions")) return;
    const match = codeEl.className.match(/language-([a-z0-9_+#-]+)/i);
    let lang = match ? match[1].toLowerCase() : "python";
    if (lang === "c++") lang = "cpp";

    const actions = document.createElement("div");
    actions.className = "code-actions";

    const copyBtn = document.createElement("button");
    copyBtn.className = "code-action-btn";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(codeEl.textContent).then(() => {
        copyBtn.textContent = "Copied!";
        setTimeout(() => copyBtn.textContent = "Copy", 1500);
      });
    });

    const sendBtn = document.createElement("button");
    sendBtn.className = "code-action-btn primary";
    sendBtn.textContent = "→ Code tab";
    sendBtn.addEventListener("click", () => {
      DOM.codeEditor.value = codeEl.textContent;
      if ([...DOM.langSelect.options].some(o => o.value === lang)) {
        DOM.langSelect.value = lang;
        DOM.editorLangBadge.textContent = lang;
      }
      switchToTab("code");
      showToast("Code loaded into editor");
    });

    actions.appendChild(copyBtn);
    actions.appendChild(sendBtn);

    codeEl.parentElement.style.position = "relative";
    codeEl.parentElement.appendChild(actions);
    hljs.highlightElement(codeEl);
  });
}

function formatContent(text) {
  const escape = s => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");

  const codeBlocks = [];
  text = text.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    codeBlocks.push(`<pre><code class="language-${lang || 'plaintext'}">${escape(code.trimEnd())}</code></pre>`);
    return `__CODE_BLOCK_${codeBlocks.length - 1}__`;
  });

  text = text.replace(/`([^`]+)`/g, (_, c) => `<code>${escape(c)}</code>`);
  text = text.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*(.*?)\*/g, "<em>$1</em>");

  text = text.split(/\n\n+/).map(p => {
    if (p.trim().startsWith("__CODE_BLOCK_")) return p;
    return `<p>${p.replace(/\n/g, "<br>")}</p>`;
  }).join("");

  codeBlocks.forEach((block, i) => {
    text = text.replace(`__CODE_BLOCK_${i}__`, block);
  });

  return text;
}

function scrollBottom() {
  DOM.messages.scrollTop = DOM.messages.scrollHeight;
}

// ── Typing indicator ──────────────────────────────────
function showTyping() {
  removeTyping();
  const div = document.createElement("div");
  div.className = "typing-bubble";
  div.id = "typing-indicator";
  div.innerHTML = `<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>`;
  DOM.messages.appendChild(div);
  scrollBottom();
}
function removeTyping() {
  const el = $("typing-indicator");
  if (el) el.remove();
}

// ══════════════════════════════════════════════════════
//   SEND MESSAGE (streaming SSE)
// ══════════════════════════════════════════════════════

DOM.userInput.addEventListener("input", () => {
  // Auto-resize
  DOM.userInput.style.height = "auto";
  DOM.userInput.style.height = Math.min(DOM.userInput.scrollHeight, 160) + "px";
  // Enable send button
  DOM.sendBtn.disabled = DOM.userInput.value.trim() === "" || state.streaming;
});

DOM.userInput.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});

DOM.sendBtn.addEventListener("click", sendMessage);

DOM.stopBtn.addEventListener("click", () => {
  if (state.abortController) {
    state.abortController.abort();
    state.abortController = null;
  }
});

async function sendMessage() {
  if (state.streaming) return;
  const text = DOM.userInput.value.trim();
  if (!text) return;

  if (!state.activeChatId) {
    const res  = await fetch("/api/chats", { method: "POST" });
    const chat = await res.json();
    state.chats.unshift(chat);
    await selectChat(chat.id);
  }

  // Clear input
  DOM.userInput.value = "";
  DOM.userInput.style.height = "auto";
  DOM.sendBtn.disabled = true;
  state.streaming = true;

  // Set up abort controller for this stream
  state.abortController = new AbortController();

  // Toggle buttons: hide send, show stop
  DOM.sendBtn.classList.add("hidden");
  DOM.stopBtn.classList.remove("hidden");

  // Remove empty state if present
  const empty = DOM.messages.querySelector(".empty-state");
  if (empty) empty.remove();

  // Show user bubble
  DOM.messages.appendChild(buildBubble("user", text, now()));
  showTyping();
  scrollBottom();

  const model = DOM.modelSelect.value;

  // Stream via EventSource (POST via fetch + ReadableStream)
  try {
    const res = await fetch(`/api/chats/${state.activeChatId}/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text, model }),
      signal: state.abortController.signal,
    });

    if (!res.ok) {
      const err = await res.json();
      removeTyping();
      DOM.messages.appendChild(buildBubble("assistant", `⚠ ${err.error || "Error"}`));
      state.streaming = false;
      DOM.sendBtn.disabled = false;
      return;
    }

    // SSE reader
    const reader  = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer    = "";
    let fullReply = "";
    let aiBubble  = null;
    let aiBubbleText = null;
    removeTyping();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop(); // keep incomplete line

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const raw = line.slice(6).trim();
        if (!raw) continue;
        try {
          const chunk = JSON.parse(raw);

          if (chunk.error) {
            removeTyping();
            DOM.messages.appendChild(buildBubble("assistant", `⚠ ${chunk.error}`));
            break;
          }

          if (chunk.token) {
            fullReply += chunk.token;
            if (!aiBubble) {
              // Create streaming bubble
              const wrap = document.createElement("div");
              wrap.className = "message assistant";
              const meta = document.createElement("div");
              meta.className = "msg-meta";
              meta.textContent = `Assistant  ${now()}`;
              const bubble = document.createElement("div");
              bubble.className = "bubble";
              aiBubbleText = bubble;
              wrap.appendChild(meta);
              wrap.appendChild(bubble);
              DOM.messages.appendChild(wrap);
              aiBubble = wrap;
            }
            // Stream render — live update
            aiBubbleText.innerHTML = formatContent(fullReply);
            aiBubbleText.querySelectorAll("pre code").forEach(c => hljs.highlightElement(c));
            scrollBottom();
          }

          if (chunk.done) {
            attachCodeButtons(aiBubbleText);
            // Update title in sidebar
            if (chunk.title) {
              const chatItem = state.chats.find(c => c.id === state.activeChatId);
              if (chatItem) {
                chatItem.title = chunk.title;
                DOM.chatTitle.textContent = chunk.title;
                renderChatList();
              }
            }
          }
        } catch (_) {}
      }
    }
  } catch (err) {
    removeTyping();
    if (err.name === "AbortError") {
      // User clicked stop — show toast, keep partial reply
      showToast("Generation stopped");
    } else {
      DOM.messages.appendChild(buildBubble("assistant", `⚠ Network error: ${err.message}`));
    }
  }

  state.streaming = false;
  state.abortController = null;

  // Toggle buttons: show send, hide stop
  DOM.stopBtn.classList.add("hidden");
  DOM.sendBtn.classList.remove("hidden");
  DOM.sendBtn.disabled = DOM.userInput.value.trim() === "";
}

function now() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ══════════════════════════════════════════════════════
//   CODE EXECUTOR
// ══════════════════════════════════════════════════════

DOM.langSelect.addEventListener("change", () => {
  DOM.editorLangBadge.textContent = DOM.langSelect.value;
});

// Tab key in editor
DOM.codeEditor.addEventListener("keydown", e => {
  if (e.key === "Tab") {
    e.preventDefault();
    const s = DOM.codeEditor.selectionStart;
    const t = DOM.codeEditor.value;
    DOM.codeEditor.value = t.substring(0, s) + "  " + t.substring(DOM.codeEditor.selectionEnd);
    DOM.codeEditor.selectionStart = DOM.codeEditor.selectionEnd = s + 2;
  }
  // Ctrl+Enter / Cmd+Enter to run
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    runCode();
  }
});

DOM.runBtn.addEventListener("click", runCode);
DOM.explainBtn.addEventListener("click", () => {
  const code = DOM.codeEditor.value.trim();
  const lang = DOM.langSelect.value;
  if (!code) {
    showToast("No code to explain");
    return;
  }
  
  switchToTab("chat");
  const prompt = `Please explain the following ${lang} code:\n\n\`\`\`${lang}\n${code}\n\`\`\``;
  DOM.userInput.value = prompt;
  DOM.userInput.dispatchEvent(new Event("input"));
  sendMessage();
});
DOM.clearBtn.addEventListener("click", () => {
  DOM.codeEditor.value = "";
  DOM.codeOutput.innerHTML = `<span class="output-placeholder">Run code to see output here…</span>`;
  DOM.runtimeBadge.textContent = "";
  DOM.runtimeBadge.className = "runtime-badge";
  // Hide overview panel
  DOM.codeOverview.classList.add("hidden");
  DOM.ovLang.textContent = "—";
  DOM.ovLines.textContent = "—";
  DOM.ovRuntime.textContent = "—";
  DOM.ovStatus.textContent = "—";
});
DOM.copyBtn.addEventListener("click", () => {
  navigator.clipboard.writeText(DOM.codeEditor.value).then(() => {
    DOM.copyBtn.classList.add("copied");
    showToast("Copied to clipboard");
    setTimeout(() => DOM.copyBtn.classList.remove("copied"), 1500);
  });
});

async function runCode() {
  const code = DOM.codeEditor.value.trim();
  const lang = DOM.langSelect.value;
  if (!code) return;

  DOM.runBtn.classList.add("running");
  DOM.runBtn.textContent = "Running…";
  DOM.runtimeBadge.textContent = "";
  DOM.runtimeBadge.className = "runtime-badge";
  DOM.codeOutput.innerHTML = `<div class="output-spinner"><div class="spinner-ring"></div> Running ${lang}…</div>`;

  try {
    const res  = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, language: lang }),
    });
    const data = await res.json();

    if (data.error) {
      DOM.codeOutput.innerHTML = `<span class="output-error">⚠ ${escapeHtml(data.error)}</span>`;
      DOM.runtimeBadge.textContent = "error";
      DOM.runtimeBadge.className = "runtime-badge err";
    } else {
      let html = "";
      if (data.compile_output) {
        html += `<div class="output-section-header">── COMPILER ──</div>${escapeHtml(data.compile_output)}\n\n`;
      }
      html += `<div class="output-section-header">── OUTPUT ──</div>`;
      html += data.stdout
        ? `<span class="output-ok">${escapeHtml(data.stdout)}</span>`
        : `<span class="output-placeholder">(no output)</span>`;
      if (data.stderr) {
        html += `\n\n<div class="output-section-header">── STDERR ──</div><span class="output-error">${escapeHtml(data.stderr)}</span>`;
      }
      DOM.codeOutput.innerHTML = html;

      const ok = data.returncode === 0;
      DOM.runtimeBadge.textContent = `⏱ ${data.runtime_ms}ms  ·  exit ${data.returncode}`;
      DOM.runtimeBadge.className   = `runtime-badge ${ok ? "ok" : "err"}`;

      // Update overview / analyser panel
      const lineCount = code.split("\n").length;
      DOM.ovLang.textContent = lang.charAt(0).toUpperCase() + lang.slice(1);
      DOM.ovLines.textContent = lineCount;
      DOM.ovRuntime.textContent = `${data.runtime_ms} ms`;
      DOM.ovStatus.textContent = ok ? "✓ Success" : `✗ Exit ${data.returncode}`;
      DOM.ovStatus.className = `overview-value ${ok ? "status-ok" : "status-err"}`;
      DOM.codeOverview.classList.remove("hidden");
    }
  } catch (err) {
    DOM.codeOutput.innerHTML = `<span class="output-error">⚠ ${escapeHtml(err.message)}</span>`;
  }

  DOM.runBtn.classList.remove("running");
  DOM.runBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg> Run`;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g,"&amp;").replace(/</g,"&lt;")
    .replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

// ══════════════════════════════════════════════════════
//   TOAST
// ══════════════════════════════════════════════════════

let toastEl = null;
function showToast(msg) {
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.id = "toast";
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => toastEl.classList.remove("show"), 2000);
}

// ══════════════════════════════════════════════════════
//   INIT
// ══════════════════════════════════════════════════════

(async function init() {
  await checkOllama();
  await loadChatList();
  // Poll status every 30s
  setInterval(checkOllama, 30000);
})();
