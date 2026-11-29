import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (process.platform !== "darwin") process.exit(0);

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const binary = join(root, "mac/HereTalkSTT.app/Contents/MacOS/HereTalkSTT");
if (existsSync(binary)) process.exit(0);

console.log("Building HereTalk speech helper…");
const result = spawnSync("npm", ["run", "build:stt"], {
  cwd: root,
  stdio: "inherit",
  shell: true,
});
process.exit(result.status ?? 1);
