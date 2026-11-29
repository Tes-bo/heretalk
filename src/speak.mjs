import { execFile, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
let cachedVoice;
const queue = [];
let pumping = false;
let generation = 0;

function parseChineseVoices(stdout) {
  const rows = [];
  for (const line of String(stdout).split("\n")) {
    const match = line.match(/^(.*?)\s+(zh[_-]CN)\s+#/i);
    if (!match) continue;
    rows.push(match[1].trim());
  }
  return rows;
}

const SKIP = /eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i;

async function chineseVoice() {
  if (cachedVoice) return cachedVoice;
  try {
    const { stdout } = await execFileAsync("say", ["-v", "?"], { timeout: 5000 });
    const voices = parseChineseVoices(stdout).filter((name) => !SKIP.test(name));
    cachedVoice =
      voices.find((name) => /tingting/i.test(name)) ||
      voices.find((name) => /meijia/i.test(name)) ||
      voices[0] ||
      "Tingting";
  } catch {
    cachedVoice = "Tingting";
  }
  return cachedVoice;
}

function edgeTtsBin() {
  const which = spawnSync("which", ["edge-tts"], { encoding: "utf8" });
  const found = which.stdout?.trim();
  return found && existsSync(found) ? found : null;
}

function stopSpeech() {
  generation += 1;
  queue.length = 0;
  try {
    execFile("killall", ["say"], () => {});
  } catch {
    /* ignore */
  }
  try {
    execFile("pkill", ["-f", "edge-tts"], () => {});
  } catch {
    /* ignore */
  }
  try {
    execFile("killall", ["afplay"], () => {});
  } catch {
    /* ignore */
  }
}

async function speakWithEdge(text, gen) {
  const bin = edgeTtsBin();
  if (!bin) return false;
  const dir = join(tmpdir(), "heretalk-tts");
  mkdirSync(dir, { recursive: true });
  const out = join(dir, `${Date.now()}-${Math.random().toString(16).slice(2)}.mp3`);
  try {
    await execFileAsync(
      bin,
      [
        "--voice",
        "zh-CN-XiaoxiaoNeural",
        "--rate",
        "+8%",
        "--text",
        text,
        "--write-media",
        out,
      ],
      { timeout: 60000 },
    );
    if (gen !== generation) return true;
    await execFileAsync("afplay", [out], { timeout: 120000 });
    return true;
  } catch {
    return false;
  } finally {
    try {
      unlinkSync(out);
    } catch {
      /* ignore */
    }
  }
}

async function speakWithSay(text, gen) {
  if (gen !== generation) return;
  const voice = await chineseVoice();
  if (gen !== generation) return;
  await new Promise((resolve, reject) => {
    const run = spawn("say", ["-v", voice, "-r", "195", text], {
      stdio: "ignore",
    });
    run.on("exit", () => resolve());
    run.on("error", reject);
  });
}

async function actuallySay(text, gen) {
  const usedEdge = await speakWithEdge(text, gen);
  if (usedEdge || gen !== generation) return;
  await speakWithSay(text, gen);
}

async function pump() {
  if (pumping) return;
  pumping = true;
  while (queue.length) {
    const item = queue.shift();
    if (!item || item.gen !== generation) continue;
    try {
      await actuallySay(item.text, item.gen);
    } catch (err) {
      console.error("tts failed", err);
    }
  }
  pumping = false;
}

function speakMac(text) {
  const spoken = String(text || "").replace(/\s+/g, " ").trim();
  if (!spoken) return;
  queue.push({ text: spoken, gen: generation });
  pump();
}

function drainSpeech() {
  return new Promise((resolve) => {
    const tick = () => {
      if (!pumping && queue.length === 0) resolve();
      else setTimeout(tick, 40);
    };
    tick();
  });
}

function ttsBackend() {
  return edgeTtsBin() ? "edge-tts" : "say";
}

export { speakMac, drainSpeech, stopSpeech, ttsBackend };
