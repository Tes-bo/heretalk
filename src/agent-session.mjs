import { Agent, Cursor } from "@cursor/sdk";
import { drainSpeech, speakMac, stopSpeech } from "./speak.mjs";

const READ_TOOLS = ["read", "grep", "glob", "ls"];
const WRITE_TOOLS = ["read", "grep", "glob", "ls", "edit", "delete"];
const FALLBACK_MODEL = "composer-2.5";

const WRAP_READ =
  "Reply briefly in the user's language, spoken style, one or two sentences. Do not edit files. Read first, then answer. User said: ";
const WRAP_WRITE =
  "Reply briefly in the user's language, spoken style. You may edit files when needed. Keep changes small. User said: ";

export async function authStatus() {
  try {
    const status = await Cursor.auth.status();
    if (status?.status !== "logged-in") return status || { status: "logged-out" };
    // auth.status can report logged-in while the minted key is already rejected.
    try {
      await Cursor.models.list();
      return status;
    } catch (err) {
      const msg = String(err?.message || err);
      if (/invalid user api key|invalid api key|401/i.test(msg)) {
        return { status: "logged-out", reason: "invalid-api-key" };
      }
      return status;
    }
  } catch {
    return { status: "logged-out" };
  }
}

export async function login({ onLoginUrl } = {}) {
  try {
    await Cursor.auth.logout();
  } catch {
    /* ignore */
  }
  const { spawn } = await import("node:child_process");
  const openUrl = (url) => {
    try {
      onLoginUrl?.(url);
    } catch {
      /* ignore */
    }
    // Force the system browser; SDK's default opener can be a no-op in some shells.
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
  };
  return Cursor.auth.login({
    apiKeyName: "HereTalk",
    openBrowser: openUrl,
    onLoginUrl: openUrl,
  });
}

export async function listModels() {
  try {
    const models = await Cursor.models.list();
    return models.map((m) => ({
      id: m.id,
      name: m.displayName || m.id,
    }));
  } catch (err) {
    const msg = String(err?.message || err);
    if (/invalid user api key|invalid api key|401/i.test(msg)) {
      throw err;
    }
    return [];
  }
}

export class TalkSession {
  constructor(emit) {
    this.emit = emit;
    this.agent = null;
    this.cwd = null;
    this.run = null;
    this.first = true;
    this.modelId = FALLBACK_MODEL;
    this.writeMode = false;
    this.turn = 0;
  }

  async attach(cwd, modelId = this.modelId, { writeMode = this.writeMode } = {}) {
    await this.hangup({ keepCwd: false });
    this.cwd = cwd;
    this.modelId = modelId || FALLBACK_MODEL;
    this.writeMode = Boolean(writeMode);
    this.first = true;
    this.turn = 0;
    const model = this.modelId.startsWith("composer-2")
      ? { id: this.modelId, params: [{ id: "fast", value: "true" }] }
      : { id: this.modelId };
    try {
      this.agent = await Agent.create({
        model,
        name: "HereTalk",
        tools: this.writeMode ? WRITE_TOOLS : READ_TOOLS,
        local: { cwd },
      });
    } catch (err) {
      this.cwd = null;
      throw err;
    }
    this.emit({
      type: "ready",
      path: cwd,
      model: this.modelId,
      writeMode: this.writeMode,
    });
  }

  async setWriteMode(writeMode) {
    this.writeMode = Boolean(writeMode);
    if (this.cwd) {
      await this.attach(this.cwd, this.modelId, { writeMode: this.writeMode });
    }
  }

  async interrupt() {
    stopSpeech();
    this.turn += 1;
    if (this.run) {
      try {
        await this.run.cancel();
      } catch {
        /* ignore */
      }
      this.run = null;
    }
    this.emit({ type: "status", value: "listening", detail: "interrupted" });
  }

  async say(text) {
    const spoken = text.trim();
    if (!spoken) return;
    if (!this.agent) throw new Error("No project selected");
    const myTurn = ++this.turn;
    if (this.run) {
      try {
        await this.run.cancel();
      } catch {
        /* already finished */
      }
      this.run = null;
    }

    const wrap = this.writeMode ? WRAP_WRITE : WRAP_READ;
    const prompt = this.first ? `${wrap}${spoken}` : spoken;
    this.first = false;
    this.emit({ type: "status", value: "thinking" });

    let acc = "";
    let spokenAt = 0;
    const flushVoice = () => {
      if (myTurn !== this.turn) return;
      const pending = acc.slice(spokenAt);
      const parts = pending.split(/(?<=[。！？!?．.;\n])/);
      if (parts.length < 2) return;
      const ready = parts.slice(0, -1).join("");
      if (!ready.trim()) return;
      spokenAt += ready.length;
      speakMac(ready);
    };

    const run = await this.agent.send(prompt, {
      onDelta: ({ update }) => {
        if (myTurn !== this.turn) return;
        if (update.type === "text-delta" && update.text) {
          acc += update.text;
          this.emit({ type: "delta", text: update.text });
          flushVoice();
        }
      },
    });
    this.run = run;

    for await (const event of run.stream()) {
      if (myTurn !== this.turn) break;
      if (event.type === "tool_call" && event.status === "running") {
        this.emit({ type: "status", value: "thinking", detail: "reading code" });
      }
      if (event.type === "assistant" && event.message?.content) {
        for (const block of event.message.content) {
          if (block.type === "text" && block.text) acc = acc || block.text;
        }
      }
    }

    if (myTurn !== this.turn) return;
    const result = await run.wait();
    if (myTurn !== this.turn) return;
    this.run = null;
    const finalText =
      (typeof result.result === "string" && result.result.trim()) || acc.trim();
    if (result.status === "error") {
      this.emit({
        type: "error",
        message: result.error?.message || "The model did not answer",
      });
    }
    this.emit({
      type: "assistant",
      text: finalText,
      status: result.status,
    });
    const rest = (finalText || acc).slice(spokenAt).trim();
    if (rest) speakMac(rest);
    await drainSpeech();
    if (myTurn !== this.turn) return;
    this.emit({ type: "spoken" });
  }

  async hangup({ keepCwd = false } = {}) {
    stopSpeech();
    this.turn += 1;
    if (this.run) {
      try {
        await this.run.cancel();
      } catch {
        /* ignore */
      }
      this.run = null;
    }
    if (this.agent) {
      try {
        this.agent.close();
      } catch {
        /* ignore */
      }
      this.agent = null;
    }
    if (!keepCwd) {
      this.cwd = null;
      this.first = true;
    }
  }
}
