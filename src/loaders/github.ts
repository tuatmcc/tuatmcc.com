import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { glob } from "astro/loaders";

/** Returns a loader even when syncing fails; content may then be missing. */
export function syncedContentGlob(
  pattern: string | readonly string[],
  base: string,
) {
  ensureContentRepo();
  return glob({
    pattern: typeof pattern === "string" ? pattern : [...pattern],
    base,
  });
}

const REPO_URL = "https://github.com/tuatmcc/hp-md-content.git";
const CONTENT_DIR = path.resolve(process.cwd(), "content");

const stripGitSuffix = (url: string) => url.replace(/\.git$/u, "");

function ensureContentRepo() {
  try {
    if (isGitRepo(CONTENT_DIR)) {
      if (!isCorrectRemote(CONTENT_DIR, REPO_URL)) {
        reclone();
        return;
      }
      try {
        execSync("git pull", { cwd: CONTENT_DIR, stdio: "inherit" });
      } catch {
        reclone();
      }
      return;
    }

    if (fs.existsSync(CONTENT_DIR)) {
      reclone();
      return;
    }

    clone();
  } catch {
    try {
      reclone();
    } catch {}
  }
}

function isGitRepo(dir: string): boolean {
  try {
    if (!fs.existsSync(dir)) return false;
    execSync("git rev-parse --is-inside-work-tree", {
      cwd: dir,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function isCorrectRemote(dir: string, expectedUrl: string): boolean {
  try {
    const out = execSync("git remote get-url origin", {
      cwd: dir,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    return stripGitSuffix(out) === stripGitSuffix(expectedUrl);
  } catch {
    return false;
  }
}

function clone() {
  fs.mkdirSync(path.dirname(CONTENT_DIR), { recursive: true });
  execSync(`git clone ${REPO_URL} ${quotePath(CONTENT_DIR)}`, {
    stdio: "inherit",
  });
}

function reclone() {
  try {
    if (fs.existsSync(CONTENT_DIR)) {
      fs.rmSync(CONTENT_DIR, { recursive: true, force: true });
    }
  } catch {
    try {
      const backup = `${CONTENT_DIR}.bak-${Date.now()}`;
      fs.renameSync(CONTENT_DIR, backup);
      fs.rmSync(backup, { recursive: true, force: true });
    } catch {}
  }
  clone();
}

function quotePath(p: string): string {
  if (p.includes(" ")) return `"${p.replaceAll('"', '\\"')}"`;
  return p;
}
