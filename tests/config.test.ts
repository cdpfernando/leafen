import { describe, expect, it } from "vitest";
import commitlintConfig from "../commitlint.config.js";
import playwrightConfig from "../playwright.config.ts";

describe("playwright.config", () => {
  it("serves next build then next start, never next dev", () => {
    const server = playwrightConfig.webServer;
    expect(Array.isArray(server)).toBe(false);
    const command = (server as { command: string }).command;
    expect(command).toMatch(/next build && .*next start/);
    expect(command).not.toMatch(/next dev/);
    expect(
      (server as { reuseExistingServer?: boolean }).reuseExistingServer,
    ).toBe(false);
  });

  it("has one chromium project 360 px wide", () => {
    expect(playwrightConfig.projects).toHaveLength(1);
    const [project] = playwrightConfig.projects ?? [];
    expect(project.name).toBe("chromium");
    expect(project.use?.browserName).toBe("chromium");
    expect(project.use?.viewport?.width).toBe(360);
  });
});

describe("commitlint.config", () => {
  it("extends @commitlint/config-conventional", () => {
    expect(commitlintConfig.extends).toEqual([
      "@commitlint/config-conventional",
    ]);
  });

  it("turns commitlint's default ignores off", () => {
    expect(commitlintConfig.defaultIgnores).toBe(false);
  });
});
