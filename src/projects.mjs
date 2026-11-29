import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const IDES = {
  cursor: {
    id: "cursor",
    processName: "Cursor",
    storage: join(
      homedir(),
      "Library/Application Support/Cursor/User/globalStorage/storage.json",
    ),
  },
  kiro: {
    id: "kiro",
    processName: "Kiro",
    storage: join(
      homedir(),
      "Library/Application Support/Kiro/User/globalStorage/storage.json",
    ),
  },
};

function parseFolderUri(uri, ide) {
  if (!uri || typeof uri !== "string") return null;
  if (uri.startsWith("file://")) {
    const path = decodeURIComponent(uri.slice("file://".length));
    return {
      id: `${ide}:${uri}`,
      uri,
      name: basename(path) || path,
      path,
      kind: "local",
      talkable: existsSync(path),
      ide,
    };
  }
  if (uri.startsWith("vscode-remote://")) {
    try {
      const rest = uri.slice("vscode-remote://".length);
      const slash = rest.indexOf("/");
      const spec = decodeURIComponent(slash === -1 ? rest : rest.slice(0, slash));
      const remotePath = slash === -1 ? "" : decodeURIComponent(rest.slice(slash));
      const name = basename(remotePath) || spec;
      return {
        id: `${ide}:${uri}`,
        uri,
        name,
        path: remotePath || uri,
        remoteAuthority: spec,
        kind: "remote",
        talkable: false,
        hint: "Map a local checkout to talk about this remote folder",
        ide,
      };
    } catch {
      return {
        id: `${ide}:${uri}`,
        uri,
        name: uri,
        path: uri,
        kind: "remote",
        talkable: false,
        hint: "Map a local checkout to talk about this remote folder",
        ide,
      };
    }
  }
  return null;
}

async function frontTitles(processName) {
  try {
    const { stdout } = await execFileAsync(
      "osascript",
      [
        "-e",
        `tell application "System Events" to get name of windows of process ${JSON.stringify(processName)}`,
      ],
      { timeout: 2000 },
    );
    return stdout
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function isCurrent(project, titles) {
  if (!titles.length) return false;
  const name = project.name.toLowerCase();
  const path = (project.path || "").toLowerCase();
  return titles.some((title) => {
    const t = title.toLowerCase();
    return t.includes(name) || (path && t.includes(basename(path).toLowerCase()));
  });
}

export function storagePath(ide = "cursor") {
  return (IDES[ide] || IDES.cursor).storage;
}

export function allStoragePaths() {
  return Object.values(IDES).map((item) => item.storage);
}

/**
 * Apply remembered remote URI -> local path mappings so SSH workspaces
 * become talkable when the user has a local checkout.
 */
export function applyRemoteMaps(projects, maps = {}) {
  return projects.map((project) => {
    if (project.kind !== "remote") return project;
    const mapped = maps[project.uri] || maps[project.id];
    if (!mapped || !existsSync(mapped)) return project;
    return {
      ...project,
      path: mapped,
      talkable: true,
      mappedLocal: mapped,
      hint: `Local map: ${mapped}`,
    };
  });
}

export async function listIdeProjects(ide = "cursor") {
  const spec = IDES[ide] || IDES.cursor;
  let opened = [];
  let recent = [];
  let lastActive = "";
  if (existsSync(spec.storage)) {
    const raw = JSON.parse(readFileSync(spec.storage, "utf8"));
    opened = raw.windowsState?.openedWindows ?? [];
    recent = raw.backupWorkspaces?.folders ?? [];
    lastActive = raw.windowsState?.lastActiveWindow?.folder || "";
  }

  const byId = new Map();
  const add = (uri, open) => {
    const project = parseFolderUri(uri, spec.id);
    if (!project) return;
    const prev = byId.get(project.id);
    byId.set(project.id, {
      ...project,
      open: Boolean(open || prev?.open),
    });
  };

  for (const win of opened) {
    if (win.folder) add(win.folder, true);
  }
  if (lastActive) add(lastActive, true);
  for (const folder of recent) {
    add(folder.folderUri, false);
  }

  const titles = lastActive ? [] : await frontTitles(spec.processName);
  const items = [...byId.values()].map((project) => ({
    ...project,
    current: lastActive
      ? project.id === `${spec.id}:${lastActive}`
      : isCurrent(project, titles),
  }));
  if (!items.some((p) => p.current && p.talkable)) {
    const localOpen = items.find((p) => p.talkable && p.open);
    if (localOpen) localOpen.current = true;
  }

  items.sort((a, b) => {
    if (a.talkable !== b.talkable) return a.talkable ? -1 : 1;
    if (a.current !== b.current) return a.current ? -1 : 1;
    if (a.open !== b.open) return a.open ? -1 : 1;
    return a.name.localeCompare(b.name, "en");
  });

  return items;
}

export async function listCursorProjects() {
  return listIdeProjects("cursor");
}

export async function pickFolder(ide = "cursor") {
  const { stdout } = await execFileAsync(
    "osascript",
    ["-e", 'POSIX path of (choose folder with prompt "Choose a project folder")'],
    { timeout: 120000 },
  );
  const path = stdout.trim().replace(/\/$/, "");
  if (!path) throw new Error("cancelled");
  return {
    id: `${ide}:file://${path}`,
    uri: `file://${path}`,
    name: basename(path),
    path,
    kind: "local",
    talkable: true,
    open: false,
    current: false,
    ide,
  };
}
