import { createServer } from "node:net";
import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import {
  askEngine,
  type EngineConfig,
  JEV_BASE_URL,
  triageEngineConfig,
} from "../lib/triage-engine.ts";
import {
  COLOURS,
  type Colour,
  type Outcome,
  startTriageSubstitute,
  type TriageSubstitute,
} from "../scripts/triage-substitute-lib.ts";

const open: TriageSubstitute[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map((s) => s.close()));
});

async function substitute(
  decide?: (image: Uint8Array) => Outcome,
): Promise<TriageSubstitute> {
  const s = await startTriageSubstitute(decide ? { decide } : {});
  open.push(s);
  return s;
}

function config(engine: "jev" | "vision_llm", url: string): EngineConfig {
  const found = triageEngineConfig({
    TRIAGE_ENGINE: engine,
    ANTHROPIC_API_KEY: "chave-anthropic-teste",
    TYPESAFE_API_KEY: "chave-typesafe-teste",
    TRIAGE_ENDPOINT: url,
  });
  if (!found) throw new Error("sem motor");
  return found;
}

async function jpeg(colour: Colour = "green"): Promise<Uint8Array> {
  const [r, g, b] = COLOURS[colour];
  return new Uint8Array(
    await sharp({
      create: { width: 64, height: 48, channels: 3, background: { r, g, b } },
    })
      .jpeg()
      .toBuffer(),
  );
}

/** A port nothing listens on. */
async function closedPort(): Promise<string> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return `http://127.0.0.1:${port}`;
}

describe("vision_llm", () => {
  it("uma chamada com claude-haiku-5-5, a imagem em base64 e a saída estruturada", async () => {
    const s = await substitute(() => ({
      kind: "answer",
      blurry: 0.42,
      eyesClosed: 0.91,
    }));
    const image = await jpeg();
    const result = await askEngine(config("vision_llm", s.url), image);
    expect(result).toEqual({ blurry: 0.42, eyesClosed: 0.91 });
    expect(s.received).toHaveLength(1);
    const [call] = s.received;
    expect(call.path).toBe("/v1/messages");
    expect(call.headers.authorization).toBe("Bearer chave-anthropic-teste");
    expect(call.body.model).toBe("claude-haiku-5-5");
    const content = (
      call.body.messages as { content: Record<string, unknown>[] }[]
    )[0].content;
    const images = content.filter((block) => block.type === "image");
    expect(images).toHaveLength(1);
    expect(images[0].source).toMatchObject({
      type: "base64",
      media_type: "image/jpeg",
    });
    expect(call.image).toEqual(image);
    const format = (
      call.body.output_config as {
        format: {
          type: string;
          schema: {
            properties: Record<string, { type: string }>;
            required: string[];
          };
        };
      }
    ).format;
    expect(format.type).toBe("json_schema");
    expect(format.schema.properties).toEqual({
      blurry: { type: "number" },
      eyesClosed: { type: "number" },
    });
    expect([...format.schema.required].sort()).toEqual([
      "blurry",
      "eyesClosed",
    ]);
  });
});

describe("jev", () => {
  it("uma chamada com Bearer, a imagem e duas perguntas noul", async () => {
    const s = await substitute(() => ({
      kind: "answer",
      blurry: 0.42,
      eyesClosed: 0.91,
    }));
    const image = await jpeg();
    const result = await askEngine(config("jev", s.url), image);
    expect(result).toEqual({ blurry: 0.42, eyesClosed: 0.91 });
    expect(s.received).toHaveLength(1);
    const [call] = s.received;
    expect(call.path).toBe("/v1/systemone");
    expect(call.headers.authorization).toBe("Bearer chave-typesafe-teste");
    expect(call.image).toEqual(image);
    const questions = call.body.questions as Record<string, { type: string }>;
    expect(Object.keys(questions).sort()).toEqual(["blurry", "eyes_closed"]);
    expect(Object.values(questions).map((q) => q.type)).toEqual([
      "noul",
      "noul",
    ]);
  });
});

describe("falhas", () => {
  const cases: [string, Outcome][] = [
    ["500", { kind: "status", status: 500 }],
    [
      "resposta aos 21 s",
      { kind: "answer", blurry: 0.1, eyesClosed: 0.1, delayMs: 21_000 },
    ],
    ["não é JSON", { kind: "raw", body: "<html>erro</html>" }],
    ["sem eyesClosed", { kind: "answer", blurry: 0.4 }],
    ["eyesClosed 1.2", { kind: "answer", blurry: 0.4, eyesClosed: 1.2 }],
    ["blurry -0.1", { kind: "answer", blurry: -0.1, eyesClosed: 0.4 }],
  ];

  it("erro, conexão recusada, 21 s e fora do formato dão nada com uma chamada só", async () => {
    const image = await jpeg();
    const runs = (["jev", "vision_llm"] as const).flatMap((engine) => [
      ...cases.map(async ([label, outcome]) => {
        const s = await substitute(() => outcome);
        const started = Date.now();
        const result = await askEngine(config(engine, s.url), image);
        return {
          engine,
          label,
          result,
          calls: s.received.length,
          ms: Date.now() - started,
        };
      }),
      (async () => {
        const url = await closedPort();
        const result = await askEngine(config(engine, url), image);
        return { engine, label: "conexão recusada", result, calls: 1, ms: 0 };
      })(),
    ]);
    const results = await Promise.all(runs);
    expect(results).toHaveLength(14);
    for (const r of results) {
      expect(r.result, `${r.engine} ${r.label}`).toBeUndefined();
      expect(r.calls, `${r.engine} ${r.label}`).toBe(1);
    }
    // the boundary gave up at 20 s, not at the substitute's 21 s
    for (const r of results.filter((x) => x.label === "resposta aos 21 s")) {
      expect(r.ms, r.engine).toBeGreaterThanOrEqual(19_900);
      expect(r.ms, r.engine).toBeLessThan(21_000);
    }
  }, 60_000);

  it("0 e 1 são aceitos", async () => {
    const image = await jpeg();
    for (const engine of ["jev", "vision_llm"] as const) {
      const s = await substitute(() => ({
        kind: "answer",
        blurry: 0,
        eyesClosed: 1,
      }));
      expect(await askEngine(config(engine, s.url), image)).toEqual({
        blurry: 0,
        eyesClosed: 1,
      });
    }
  });
});

describe("ambiente", () => {
  it("sem motor quando TRIAGE_ENGINE falta, é outro valor ou a chave dele falta ou é vazia", () => {
    const none: Record<string, string | undefined>[] = [
      { ANTHROPIC_API_KEY: "k", TYPESAFE_API_KEY: "k" },
      { TRIAGE_ENGINE: "", ANTHROPIC_API_KEY: "k", TYPESAFE_API_KEY: "k" },
      {
        TRIAGE_ENGINE: "claude",
        ANTHROPIC_API_KEY: "k",
        TYPESAFE_API_KEY: "k",
      },
      { TRIAGE_ENGINE: "vision_llm", TYPESAFE_API_KEY: "k" },
      {
        TRIAGE_ENGINE: "vision_llm",
        ANTHROPIC_API_KEY: "",
        TYPESAFE_API_KEY: "k",
      },
      { TRIAGE_ENGINE: "jev", ANTHROPIC_API_KEY: "k" },
      { TRIAGE_ENGINE: "jev", TYPESAFE_API_KEY: "", ANTHROPIC_API_KEY: "k" },
    ];
    for (const env of none)
      expect(triageEngineConfig(env), JSON.stringify(env)).toBeUndefined();
    expect(
      triageEngineConfig({
        TRIAGE_ENGINE: "vision_llm",
        ANTHROPIC_API_KEY: "a",
      }),
    ).toMatchObject({ engine: "vision_llm", apiKey: "a" });
    expect(
      triageEngineConfig({ TRIAGE_ENGINE: "jev", TYPESAFE_API_KEY: "t" }),
    ).toMatchObject({ engine: "jev", apiKey: "t" });
  });

  it("TRIAGE_ENDPOINT troca a base dos dois motores e sem ela vale a do provedor", () => {
    expect(
      triageEngineConfig({
        TRIAGE_ENGINE: "vision_llm",
        ANTHROPIC_API_KEY: "a",
      })?.baseUrl,
    ).toBe("https://api.anthropic.com");
    expect(
      triageEngineConfig({ TRIAGE_ENGINE: "jev", TYPESAFE_API_KEY: "t" })
        ?.baseUrl,
    ).toBe(JEV_BASE_URL);
    for (const engine of ["jev", "vision_llm"] as const)
      expect(
        triageEngineConfig({
          TRIAGE_ENGINE: engine,
          ANTHROPIC_API_KEY: "a",
          TYPESAFE_API_KEY: "t",
          TRIAGE_ENDPOINT: "http://127.0.0.1:9200",
        })?.baseUrl,
      ).toBe("http://127.0.0.1:9200");
  });
});

describe("substituto", () => {
  it("responde os dois provedores e escolhe o resultado pela imagem", async () => {
    const s = await substitute();
    for (const engine of ["jev", "vision_llm"] as const) {
      const c = config(engine, s.url);
      expect(await askEngine(c, await jpeg("red"))).toEqual({
        blurry: 0.97,
        eyesClosed: 0.02,
      });
      expect(await askEngine(c, await jpeg("blue"))).toEqual({
        blurry: 0.03,
        eyesClosed: 0.96,
      });
      expect(await askEngine(c, await jpeg("magenta"))).toEqual({
        blurry: 0.95,
        eyesClosed: 0.94,
      });
      expect(await askEngine(c, await jpeg("green"))).toEqual({
        blurry: 0.04,
        eyesClosed: 0.03,
      });
      expect(await askEngine(c, await jpeg("black"))).toBeUndefined();
      expect(await askEngine(c, await jpeg("yellow"))).toBeUndefined();
    }
    expect(s.received).toHaveLength(12);
  });

  it("guarda os bytes de cada imagem recebida", async () => {
    const s = await substitute();
    const images = [await jpeg("red"), await jpeg("blue")];
    await askEngine(config("jev", s.url), images[0]);
    await askEngine(config("vision_llm", s.url), images[1]);
    expect(s.received.map((r) => r.image)).toEqual(images);
  });
});
