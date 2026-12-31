import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SW_PATH = path.join(ROOT, "public/sw.js");

function readSwVersion(source: string): string {
  const match = source.match(/const VERSION = "([^"]+)";/);
  if (!match?.[1]) {
    throw new Error("Version du Service Worker introuvable.");
  }
  return match[1];
}

function versionNumber(version: string): number {
  const match = version.match(/^clinique-v(\d+)$/);
  if (!match?.[1]) {
    throw new Error(`Version du Service Worker invalide : ${version}`);
  }
  return Number(match[1]);
}

describe("version du Service Worker", () => {
  it("est synchronisée avec le test de production et la documentation", () => {
    const source = readFileSync(SW_PATH, "utf8");
    const version = readSwVersion(source);

    const spec = readFileSync(
      path.join(ROOT, "tests/e2e-production/service-worker.spec.ts"),
      "utf8",
    );
    expect(spec).toContain(`${version}-static`);

    const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
    expect(readme).toContain("`public/sw.js` (" + version.replace("clinique-", "") + ")");
  });

  it("doit être incrémentée dès que public/sw.js est modifié", () => {
    const currentSource = readFileSync(SW_PATH, "utf8");
    if (!existsSync(path.join(ROOT, ".git"))) {
      return;
    }

    let previousSource: string;
    try {
      previousSource = execFileSync("git", ["show", "HEAD:public/sw.js"], {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      return;
    }

    if (previousSource === currentSource) {
      return;
    }

    const previousVersion = readSwVersion(previousSource);
    const currentVersion = readSwVersion(currentSource);
    expect(
      versionNumber(currentVersion),
      `public/sw.js a changé : incrémentez VERSION (${previousVersion} -> ${currentVersion}).`,
    ).toBeGreaterThan(versionNumber(previousVersion));
  });
});
