import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import playwrightConfig from "../playwright.config.ts";

const root = join(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" });
}

describe("repositório", () => {
  it("dependências do door 4", () => {
    expect(pkg.dependencies["drizzle-orm"]).toBe("0.45.4");
    expect(pkg.dependencies.pg).toMatch(/^\^?8\./);
    expect(pkg.dependencies.argon2).toBeDefined();
    expect(pkg.dependencies["iron-session"]).toBeDefined();
    expect(pkg.devDependencies["drizzle-kit"]).toBe("0.31.11");
    for (const name of [
      "@types/pg",
      "@electric-sql/pglite",
      "@electric-sql/pglite-socket",
    ]) {
      expect(pkg.devDependencies[name], name).toBeDefined();
      expect(pkg.dependencies[name], name).toBeUndefined();
    }
    expect(pkg.dependencies["drizzle-kit"]).toBeUndefined();
  });

  it("db:migrate usa o migrator do node-postgres", () => {
    expect(pkg.scripts["db:migrate"]).toBe("node scripts/db-migrate.ts");
    const script = readFileSync(join(root, "scripts", "db-migrate.ts"), "utf8");
    expect(script).toContain('from "drizzle-orm/node-postgres/migrator"');
    expect(script).toContain('"drizzle"');
    for (const command of Object.values<string>(pkg.scripts)) {
      expect(command).not.toMatch(/drizzle-kit (push|migrate)/);
    }
  });

  it("o playwright sobe o pglite-server, migra e roda next build e next start", () => {
    const server = playwrightConfig.webServer as {
      command: string;
      env?: Record<string, string>;
    };
    expect(server.command).toMatch(/^pnpm exec pglite-server /);
    expect(server.command).toContain("--include-database-url");
    const run =
      /--run "node scripts\/e2e-server\.ts (.+)"$/.exec(server.command)?.[1] ??
      "";
    expect(run).toMatch(
      /^pnpm db:migrate && pnpm exec next build && pnpm exec next start /,
    );
    expect(server.env?.SESSION_SECRET?.length ?? 0).toBeGreaterThanOrEqual(32);
    expect(server.env?.INVITES).toBeTruthy();
  });

  it(".mcp.json tem o stitch com a chave lida de STITCH_API_KEY", () => {
    const mcp = JSON.parse(readFileSync(join(root, ".mcp.json"), "utf8"));
    expect(mcp.mcpServers.stitch).toEqual({
      type: "http",
      url: "https://stitch.googleapis.com/mcp",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: the literal the MCP client expands
      headers: { "X-Goog-Api-Key": "${STITCH_API_KEY}" },
    });
  });

  it("nenhum arquivo rastreado tem chave de API do Google", () => {
    // Google API keys are "AIza" and 35 more characters; git grep exits 1 when nothing matches
    let found = "";
    try {
      found = git("grep", "-I", "-l", "-E", "AIza[0-9A-Za-z_-]{35}");
    } catch (error) {
      expect((error as { status: number }).status).toBe(1);
    }
    expect(found).toBe("");
  });

  it("o .gitignore deixa passar só a foto do login e as capturas", () => {
    const gitignore = readFileSync(join(root, ".gitignore"), "utf8");
    expect(gitignore).toMatch(
      /# foto de fundo do Login: gerada pelo Google via Stitch, C2PA trainedAlgorithmicMedia.*\r?\n!public\/login-hero\.jpg\r?\n/,
    );
    expect(gitignore).toContain("!.specs/features/*/captures/*.png");
    const ignored = (path: string) => {
      try {
        git("check-ignore", "-q", "--no-index", path);
        return true;
      } catch {
        return false;
      }
    };
    expect(ignored("public/login-hero.jpg")).toBe(false);
    expect(
      ignored(".specs/features/f2-conta-e-marca/captures/login-desktop.png"),
    ).toBe(false);
    for (const path of [
      "public/outra.jpg",
      "public/foto.png",
      "app/logo.png",
      ".specs/features/f2-conta-e-marca/foto.png",
    ]) {
      expect(ignored(path), path).toBe(true);
    }
  });
});

describe("banco do app", () => {
  it("o pool fecha conexão parada em 10 s e se chama leafen-app", async () => {
    const { poolConfig } = await import("../lib/db/client.ts");
    expect(poolConfig("postgresql://x@h/db")).toEqual({
      connectionString: "postgresql://x@h/db",
      idleTimeoutMillis: 10_000,
      allowExitOnIdle: true,
      application_name: "leafen-app",
    });
  });

  it("importar o módulo não abre conexão", async () => {
    vi.resetModules();
    const connect = vi.fn();
    vi.doMock("pg", async (original) => {
      const real = await original<typeof import("pg")>();
      class Pool extends real.Pool {
        connect = connect as never;
      }
      return { ...real, Pool, default: { ...real, Pool } };
    });
    const module = await import("../lib/db/client.ts");
    expect(connect).not.toHaveBeenCalled();
    // getDb builds the pool, still with no connection until the first query
    module.getDb();
    expect(connect).not.toHaveBeenCalled();
    vi.doUnmock("pg");
  });
});
