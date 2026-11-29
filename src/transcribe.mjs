import { execFile, spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { existsSync, mkdirSync } from "node:fs";
import { readFile, unlink, utimes, writeFile } from "node:fs/promises";

const execFileAsync = promisify(execFile);
const ROOT = dirname(fileURLToPath(import.meta.url));
const STT_APP = join(ROOT, "../mac/HereTalkSTT.app");
const LEGACY_STT_APP = join(ROOT, "../mac/TalkSTT.app");
const WATCH = join(homedir(), ".heretalk", "stt");

function sttAppPath() {
  if (existsSync(join(STT_APP, "Contents/MacOS/HereTalkSTT"))) return STT_APP;
  if (existsSync(join(STT_APP, "Contents/MacOS/TalkSTT"))) return STT_APP;
  return LEGACY_STT_APP;
}

function ffmpegBin() {
  for (const bin of ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "ffmpeg"]) {
    if (bin.startsWith("/") && existsSync(bin)) return bin;
    if (!bin.startsWith("/")) return bin;
  }
  return "ffmpeg";
}

function extFor(mime = "") {
  if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) return ".m4a";
  if (mime.includes("wav")) return ".wav";
  if (mime.includes("ogg")) return ".ogg";
  if (mime.includes("mpeg") || mime.includes("mp3")) return ".mp3";
  return ".webm";
}

function sttRunning() {
  const r = spawnSync("pgrep", ["-x", "HereTalkSTT"], { encoding: "utf8" });
  if (r.status === 0) return true;
  const legacy = spawnSync("pgrep", ["-x", "TalkSTT"], { encoding: "utf8" });
  return legacy.status === 0;
}

export function ensureSttDaemon() {
  mkdirSync(WATCH, { recursive: true });
  if (sttRunning()) return;
  spawnSync("open", ["-a", sttAppPath(), "--args", "--watch", WATCH], {
    stdio: "ignore",
  });
}

export function stopSttDaemon() {
  spawnSync("pkill", ["-x", "HereTalkSTT"], { stdio: "ignore" });
  spawnSync("pkill", ["-x", "TalkSTT"], { stdio: "ignore" });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(file, ms) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (existsSync(file)) return true;
    await sleep(40);
  }
  return false;
}

export async function transcribe(buffer, mime = "audio/webm") {
  if (!buffer?.length) return { text: "", error: "No audio" };
  mkdirSync(WATCH, { recursive: true });
  ensureSttDaemon();
  const readyMark = join(WATCH, ".ready");
  if (!existsSync(readyMark)) await waitFor(readyMark, 8000);

  const input = join(WATCH, "in" + extFor(mime));
  const wav = join(WATCH, "in.wav");
  const out = join(WATCH, "out.txt");
  const inReady = join(WATCH, "in.ready");
  const outReady = join(WATCH, "out.ready");
  try {
    await unlink(outReady).catch(() => {});
    await unlink(inReady).catch(() => {});
    await writeFile(input, buffer);
    await execFileAsync(
      ffmpegBin(),
      [
        "-y",
        "-loglevel",
        "error",
        "-nostdin",
        "-i",
        input,
        "-ac",
        "1",
        "-ar",
        "16000",
        "-f",
        "wav",
        wav,
      ],
      { timeout: 20000 },
    );
    await writeFile(inReady, "1");
    await utimes(inReady, new Date(), new Date());
    const ok = await waitFor(outReady, 18000);
    if (!ok) return { text: "", error: "Transcription timed out" };
    const written = existsSync(out) ? await readFile(out, "utf8") : "";
    const text = String(written || "").trim();
    await unlink(outReady).catch(() => {});
    if (text.startsWith("ERROR:")) {
      const err = text.slice(6);
      if (err.includes("speech-unauthorized")) {
        return {
          text: "",
          error: "Allow Speech Recognition, then try again",
        };
      }
      return { text: "", error: err || "Did not catch that" };
    }
    if (text) return { text };
    return { text: "", error: "Did not catch that" };
  } catch (err) {
    const msg = String(err.stderr || err.message || err);
    return { text: "", error: msg.slice(0, 180) };
  }
}
