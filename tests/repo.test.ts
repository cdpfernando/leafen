import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import semver from "semver";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

describe("package.json", () => {
  it("pins pnpm through packageManager", () => {
    expect(pkg.packageManager).toMatch(/^pnpm@\d+\.\d+\.\d+$/);
  });

  it("engines.node accepts Node 24 only", () => {
    const range: string = pkg.engines.node;
    expect(semver.satisfies("24.0.0", range)).toBe(true);
    expect(semver.satisfies("24.16.0", range)).toBe(true);
    expect(semver.satisfies("23.11.0", range)).toBe(false);
    expect(semver.satisfies("25.0.0", range)).toBe(false);
  });

  it("has next as a dependency", () => {
    expect(pkg.dependencies.next).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("repository", () => {
  it("tracks pnpm-lock.yaml", () => {
    const tracked = execFileSync("git", ["ls-files", "pnpm-lock.yaml"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(tracked.trim()).toBe("pnpm-lock.yaml");
  });

  it(".nvmrc reads 24", () => {
    expect(readFileSync(join(root, ".nvmrc"), "utf8").trim()).toBe("24");
  });

  it("uses the App Router only", () => {
    expect(existsSync(join(root, "app", "layout.tsx"))).toBe(true);
    expect(existsSync(join(root, "app", "page.tsx"))).toBe(true);
    expect(existsSync(join(root, "pages"))).toBe(false);
  });
});
