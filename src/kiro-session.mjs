import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { drainSpeech, speakMac, stopSpeech } from "./speak.mjs";

const WRAP_READ =
  "Reply briefly in the user's language, spoken style, one or two sentences. Do not edit files. Read first, then answer. User said: ";
const WRAP_WRITE =
  "Reply briefly in the user's language, spoken style. You may edit files when needed. Keep changes small. User said: ";
const TRUST_READ = "read_file,grep_search,read,grep,glob";
const TRUST_WRITE =
  "read_file,grep_search,read,grep,glob,write,str_replace,delete_file,fs_write";

function findKiroCli() {
  const candidates = [
    "/opt/homebrew/bin/kiro-cli",
    "/usr/local/bin/kiro-cli",
    join(homedir(), ".local/bin/kiro-cli"),
  ];
  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  const which = spawnSync("which", ["kiro-cli"], { encoding: "utf8" });
  const found = which.stdout?.trim();
  return found && existsSync(found) ? found : null;
}

export function kiroCliPath() {
  return findKiroCli();
}

export async function kiroAuthStatus() {
  const cli = findKiroCli();
  if (!cli) return { status: "logged-out", reason: "no-cli" };
  try {
    const result = spawnSync(cli, ["whoami"], {
      encoding: "utf8",
      timeout: 12000,
    });
    const out = `${result.stdout || ""}\n${result.stderr || ""}`;
    if (
      result.status === 0 &&
      !/not logged|unauthenticated|please log ?in|no credentials/i.test(out)
    ) {
      const account = (result.stdout || "")
        .trim()
        .split("\n")
        .map((line) => line.trim())
        .find(Boolean);
      return { status: "logged-in", account };
    }
  } catch {
    /* ignore */
  }
  return { status: "logged-out" };
}

export async function kiroLogin() {
  const cli = findKiroCli();
  if (!cli) {
    throw new Error(
      "kiro-cli is missing. Install with: brew install --cask kiro-cli, then run kiro-cli login",
    );
  }
  const script = `tell application "Terminal" to do script ${JSON.stringify(`${cli} login`)}`;
  spawnSync("osascript", ["-e", script], { timeout: 5000 });
}

export class KiroTalk {
  constructor(emit) {
    this.emit = emit;
    this.cwd = null;
    this.child = null;
    this.first = true;
    this.sessionId = null;
    this.writeMode = false;
    this.turn = 0;
  }

  async attach(cwd, { writeMode = this.writeMode } = {}) {
    await this.hangup({ keepCwd: false });
    const cli = findKiroCli();
    if (!cli) {
      throw new Error(
        "kiro-cli is missing. Install with: brew install --cask kiro-cli, then run kiro-cli login",
      );
    }
    const auth = await kiroAuthStatus();
    if (auth.status !== "logged-in") {
      throw new Error("Sign in to Kiro first. Login opens Terminal for kiro-cli login");
    }
    this.cwd = cwd;
    this.writeMode = Boolean(writeMode);
    this.first = true;
    this.sessionId = null;
    this.turn = 0;
    this.emit({ type: "ready", path: cwd, ide: "kiro", writeMode: this.writeMode });
  }

  async setWriteMode(writeMode) {
    this.writeMode = Boolean(writeMode);
  }

  async interrupt() {
    stopSpeech();
    this.turn += 1;
    if (this.child) {
      try {
        this.child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
      this.child = null;
    }
    this.emit({ type: "status", value: "listening", detail: "interrupted" });
  }

  async say(text) {
    const spoken = text.trim();
    if (!spoken) return;
    if (!this.cwd) throw new Error("No project selected");
    const cli = findKiroCli();
    if (!cli) throw new Error("kiro-cli not found");
    const myTurn = ++this.turn;
    if (this.child) {
      try {
        this.child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
      this.child = null;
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

    const args = [
      "chat",
      "--v3",
      "--no-interactive",
      `--trust-tools=${this.writeMode ? TRUST_WRITE : TRUST_READ}`,
      "--output-format",
      "stream-json",
    ];
    if (this.sessionId) args.push("--resume-id", this.sessionId);
    args.push(prompt);

    const { text: finalText, error } = await this.runChat(cli, args, (chunk) => {
      if (myTurn !== this.turn) return;
      acc += chunk;
      this.emit({ type: "delta", text: chunk });
      flushVoice();
    });

    if (myTurn !== this.turn) return;
    if (error) {
      this.emit({ type: "error", message: error });
      return;
    }

    const reply = (finalText || acc).trim();
    this.emit({
      type: "assistant",
      text: reply,
      status: "finished",
    });
    const rest = reply.slice(spokenAt).trim();
    if (rest) speakMac(rest);
    await drainSpeech();
    if (myTurn !== this.turn) return;
    this.emit({ type: "spoken" });
  }

  runChat(cli, args, onDelta) {
    return new Promise((resolve) => {
      const child = spawn(cli, args, {
        cwd: this.cwd,
        env: {
          ...process.env,
          KIRO_HEADLESS_WORKFLOW_TIMEOUT_SECS: "60",
        },
        stdio: ["ignore", "pipe", "pipe"],
      });
      this.child = child;
      let stderr = "";
      let finalText = "";
      let error = "";
      const rl = createInterface({ input: child.stdout });
      rl.on("line", (line) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith("{")) return;
        let ev;
        try {
          ev = JSON.parse(trimmed);
        } catch {
          return;
        }
        const sessionId = ev.data?.sessionId || ev.sessionId;
        if (sessionId) this.sessionId = sessionId;
        if (ev.type === "sessionUpdate") {
          const update = ev.data?.update || ev.update || {};
          if (
            update.sessionUpdate === "agent_message_chunk" &&
            update.content?.text
          ) {
            onDelta(update.content.text);
          }
          if (update.sessionUpdate === "tool_call") {
            this.emit({
              type: "status",
              value: "thinking",
              detail: "reading code",
            });
          }
        }
        if (ev.type === "runFinished") {
          finalText = ev.data?.finalText || finalText;
        }
        if (ev.type === "runError") {
          error = ev.data?.message || "Kiro did not answer";
        }
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });
      child.on("error", (err) => {
        if (this.child === child) this.child = null;
        resolve({ text: "", error: err.message });
      });
      child.on("close", (code) => {
        if (this.child === child) this.child = null;
        if (error) {
          resolve({ text: finalText, error });
          return;
        }
        if (code && !finalText) {
          const hint =
            stderr.trim().split("\n").pop() || `kiro-cli exited with ${code}`;
          resolve({ text: "", error: hint });
          return;
        }
        resolve({ text: finalText, error: "" });
      });
    });
  }

  async hangup({ keepCwd = false } = {}) {
    stopSpeech();
    this.turn += 1;
    if (this.child) {
      try {
        this.child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
      this.child = null;
    }
    if (!keepCwd) {
      this.cwd = null;
      this.first = true;
      this.sessionId = null;
    }
  }
}
