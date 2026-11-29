import { spawn, spawnSync } from "node:child_process";
import { watch } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TalkSession, authFor, listModels, loginFor } from "./session.mjs";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {
  allStoragePaths,
  applyRemoteMaps,
  listIdeProjects,
  pickFolder,
} from "./projects.mjs";
import { ensureSttDaemon, stopSttDaemon, transcribe } from "./transcribe.mjs";
import { ttsBackend } from "./speak.mjs";
import { friendlyError } from "./errors.mjs";

const PORT = Number(process.env.PORT || 4780);
const ROOT = dirname(fileURLToPath(import.meta.url));
const UI = join(ROOT, "ui/index.html");
const HOME = join(homedir(), ".heretalk");
const SETTINGS = join(HOME, "settings.json");
const LEGACY_SETTINGS = join(homedir(), ".talk-app", "settings.json");

function loadSettings() {
  for (const path of [SETTINGS, LEGACY_SETTINGS]) {
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    } catch {
      /* try next */
    }
  }
  return {};
}

function saveSettings(next) {
  mkdirSync(HOME, { recursive: true });
  writeFileSync(SETTINGS, JSON.stringify(next, null, 2));
}

const clients = new Set();
const session = new TalkSession(broadcast);
const bootSettings = loadSettings();
session.modelId = bootSettings.modelId || session.modelId;
session.ide = bootSettings.ide === "cursor" ? "cursor" : "kiro";
session.writeMode = Boolean(bootSettings.writeMode);
if (!bootSettings.ide || bootSettings.ide !== session.ide) {
  saveSettings({
    ...bootSettings,
    ide: session.ide,
    modelId: session.modelId,
    writeMode: session.writeMode,
    remoteMaps: bootSettings.remoteMaps || {},
  });
}
let lastProjects = [];
let lastModels = [];

function send(res, event) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

function broadcast(event) {
  for (const res of clients) send(res, event);
}

async function snapshot() {
  const ide = session.ide === "kiro" ? "kiro" : "cursor";
  let auth = await authFor(ide);
  const maps = loadSettings().remoteMaps || {};
  lastProjects = applyRemoteMaps(await listIdeProjects(ide), maps);
  if (ide === "cursor" && auth.status === "logged-in") {
    try {
      lastModels = await listModels();
    } catch (err) {
      const nice = friendlyError(err);
      if (nice.code === "invalid-api-key") {
        auth = { status: "logged-out", reason: "invalid-api-key" };
        lastModels = [];
      } else {
        lastModels = lastModels || [];
      }
    }
  } else if (ide === "kiro") {
    lastModels = [];
  }
  return {
    type: "snapshot",
    ide,
    auth,
    projects: lastProjects,
    models: lastModels,
    modelId: session.modelId,
    cwd: session.cwd,
    writeMode: session.writeMode,
    tts: ttsBackend(),
  };
}

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(data),
  });
  res.end(data);
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function openWindow() {
  const profile = join(HOME, "chrome");
  spawnSync("pkill", ["-f", "user-data-dir=.heretalk/chrome"], {
    stdio: "ignore",
  });
  spawnSync("pkill", ["-f", "user-data-dir=.talk-app/chrome"], {
    stdio: "ignore",
  });
  const def = join(profile, "Default");
  for (const name of [
    "Sessions",
    "Session Storage",
    "Current Session",
    "Last Session",
    "Current Tabs",
    "Last Tabs",
  ]) {
    rmSync(join(def, name), { recursive: true, force: true });
  }
  setTimeout(() => {
    spawn(
      "open",
      [
        "-na",
        "Google Chrome",
        "--args",
        `--user-data-dir=${profile}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-restore-session-state",
        "--hide-crash-restore-bubble",
        `--app=http://127.0.0.1:${PORT}`,
        "--window-size=380,680",
        "--window-position=72,72",
      ],
      { detached: true, stdio: "ignore" },
    ).unref();
  }, 500);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);

  try {
    if (req.method === "GET" && url.pathname === "/") {
      const html = readFileSync(UI);
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(html);
      return;
    }

    if (req.method === "GET" && url.pathname === "/icon.png") {
      const icon = join(ROOT, "../mac/heretalk-icon.png");
      if (!existsSync(icon)) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      const data = readFileSync(icon);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Cache-Control": "no-store",
        "Content-Length": data.length,
      });
      res.end(data);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      clients.add(res);
      send(res, await snapshot());
      req.on("close", () => clients.delete(res));
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/state") {
      json(res, 200, await snapshot());
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/login") {
      json(res, 200, { ok: true });
      broadcast({
        type: "status",
        value: "login",
        detail: session.ide === "kiro" ? "Opening Terminal…" : "Opening browser…",
      });
      loginFor(session.ide, {
        onLoginUrl: (loginUrl) => {
          console.log("login url", loginUrl);
          broadcast({ type: "login-url", url: loginUrl });
        },
      })
        .then(async () => {
          console.log("login ok");
          broadcast(await snapshot());
        })
        .catch((err) => {
          const nice = friendlyError(err);
          console.error("login failed", nice.message);
          broadcast({ type: "error", message: nice.message, code: nice.code });
        });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/ide") {
      const body = await readJson(req);
      const ide = body.ide === "kiro" ? "kiro" : "cursor";
      if (ide !== session.ide) {
        await session.hangup();
        session.ide = ide;
        saveSettings({
          ...loadSettings(),
          ide,
          modelId: session.modelId,
          writeMode: session.writeMode,
        });
      }
      json(res, 200, { ok: true, ide });
      broadcast(await snapshot());
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/write-mode") {
      const body = await readJson(req);
      await session.setWriteMode(Boolean(body.writeMode));
      saveSettings({
        ...loadSettings(),
        writeMode: session.writeMode,
        ide: session.ide,
        modelId: session.modelId,
      });
      json(res, 200, { ok: true, writeMode: session.writeMode });
      broadcast(await snapshot());
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/pick-folder") {
      try {
        const project = await pickFolder(session.ide);
        json(res, 200, { project });
      } catch {
        json(res, 200, { cancelled: true });
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/map-remote") {
      const body = await readJson(req);
      if (!body.uri) {
        json(res, 400, { error: "Remote URI required" });
        return;
      }
      let localPath = body.path;
      if (!localPath) {
        try {
          const picked = await pickFolder(session.ide);
          localPath = picked.path;
        } catch {
          json(res, 200, { cancelled: true });
          return;
        }
      }
      const settings = loadSettings();
      const remoteMaps = { ...(settings.remoteMaps || {}), [body.uri]: localPath };
      saveSettings({ ...settings, remoteMaps });
      json(res, 200, { ok: true, path: localPath });
      broadcast(await snapshot());
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/attach") {
      const body = await readJson(req);
      if (!body.path) {
        json(res, 400, { error: "Project path required" });
        return;
      }
      const ide = body.ide === "kiro" ? "kiro" : session.ide;
      const modelId = body.modelId || session.modelId;
      const writeMode =
        body.writeMode !== undefined ? Boolean(body.writeMode) : session.writeMode;
      console.log("attach", ide, body.path, modelId, writeMode ? "write" : "read");
      ensureSttDaemon();
      try {
        await session.attach(body.path, { ide, modelId, writeMode });
      } catch (err) {
        const nice = friendlyError(err);
        console.error("attach failed", nice.message);
        json(res, 401, { error: nice.message, code: nice.code });
        if (nice.auth === "logged-out") broadcast(await snapshot());
        return;
      }
      json(res, 200, {
        ok: true,
        path: body.path,
        modelId,
        ide: session.ide,
        writeMode: session.writeMode,
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/model") {
      const body = await readJson(req);
      if (!body.id) {
        json(res, 400, { error: "Model required" });
        return;
      }
      session.modelId = body.id;
      saveSettings({
        ...loadSettings(),
        modelId: body.id,
        ide: session.ide,
        writeMode: session.writeMode,
      });
      json(res, 200, { ok: true, modelId: body.id });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/transcribe") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const buf = Buffer.concat(chunks);
      const mime = req.headers["content-type"] || "audio/webm";
      console.log("transcribe", buf.length, mime);
      const result = await transcribe(buf, mime);
      console.log("transcript", result.text || result.error);
      json(res, 200, result);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/say") {
      const { text } = await readJson(req);
      console.log("say", text);
      json(res, 200, { ok: true });
      session.say(text).catch(async (err) => {
        const nice = friendlyError(err);
        console.error("say failed", nice.message);
        broadcast({ type: "error", message: nice.message, code: nice.code });
        if (nice.auth === "logged-out") broadcast(await snapshot());
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/interrupt") {
      await session.interrupt();
      json(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/hangup") {
      await session.hangup();
      stopSttDaemon();
      json(res, 200, { ok: true });
      broadcast({ type: "status", value: "idle" });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/open") {
      openWindow();
      json(res, 200, { ok: true });
      return;
    }

    res.writeHead(404);
    res.end("not found");
  } catch (err) {
    const nice = friendlyError(err);
    json(res, 500, { error: nice.message, code: nice.code });
  }
});

let storageTimer;
for (const storage of allStoragePaths()) {
  if (!existsSync(storage)) continue;
  watch(storage, () => {
    clearTimeout(storageTimer);
    storageTimer = setTimeout(async () => {
      try {
        broadcast(await snapshot());
      } catch {
        /* ignore */
      }
    }, 400);
  });
}

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    fetch(`http://127.0.0.1:${PORT}/api/open`, { method: "POST" }).finally(() =>
      process.exit(0),
    );
    return;
  }
  throw err;
});

function shutdown() {
  stopSttDaemon();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

server.listen(PORT, "127.0.0.1", () => {
  console.log(`HereTalk  http://127.0.0.1:${PORT}`);
  const shouldOpen =
    process.env.HERETALK_OPEN === "1" ||
    process.env.TALK_OPEN === "1" ||
    process.argv.includes("--open");
  if (shouldOpen) openWindow();
});
