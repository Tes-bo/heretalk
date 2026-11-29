import {
  TalkSession as CursorTalk,
  authStatus as cursorAuth,
  listModels,
  login as cursorLogin,
} from "./agent-session.mjs";
import { KiroTalk, kiroAuthStatus, kiroLogin } from "./kiro-session.mjs";

export { listModels };

export class TalkSession {
  constructor(emit) {
    this.emit = emit;
    this.ide = "cursor";
    this.writeMode = false;
    this.cursor = new CursorTalk(emit);
    this.kiro = new KiroTalk(emit);
  }

  get backend() {
    return this.ide === "kiro" ? this.kiro : this.cursor;
  }

  get cwd() {
    return this.backend.cwd;
  }

  get modelId() {
    return this.cursor.modelId;
  }

  set modelId(value) {
    this.cursor.modelId = value;
  }

  async attach(cwd, { ide, modelId, writeMode } = {}) {
    const next = ide === "kiro" ? "kiro" : "cursor";
    if (writeMode !== undefined) this.writeMode = Boolean(writeMode);
    if (next !== this.ide) {
      await this.backend.hangup();
      this.ide = next;
    }
    if (this.ide === "kiro") {
      await this.kiro.attach(cwd, { writeMode: this.writeMode });
      return;
    }
    await this.cursor.attach(cwd, modelId || this.cursor.modelId, {
      writeMode: this.writeMode,
    });
  }

  async setWriteMode(writeMode) {
    this.writeMode = Boolean(writeMode);
    await this.backend.setWriteMode(this.writeMode);
  }

  say(text) {
    return this.backend.say(text);
  }

  interrupt() {
    return this.backend.interrupt();
  }

  hangup() {
    return this.backend.hangup();
  }
}

export function authFor(ide) {
  return ide === "kiro" ? kiroAuthStatus() : cursorAuth();
}

export function loginFor(ide, opts = {}) {
  return ide === "kiro" ? kiroLogin() : cursorLogin(opts);
}
