import Anthropic from "@anthropic-ai/sdk";

/** The engines `triage_engine` may record (door 1, door 2). */
export const TRIAGE_ENGINES = ["jev", "vision_llm"] as const;
export type TriageEngineName = (typeof TRIAGE_ENGINES)[number];

/** One call, given up at 20 s, never retried (AC 9). */
export const ENGINE_TIMEOUT_MS = 20_000;

/** The model the `vision_llm` thresholds were measured on (door 2; another model is another engine). */
export const VISION_LLM_MODEL = "claude-haiku-5-5";
export const ANTHROPIC_BASE_URL = "https://api.anthropic.com";

/** TypeSafe System One, as `docs/adr/001-motor-pre-triagem.md` records it (door 2, door 6). */
export const JEV_BASE_URL = "https://api.typesafe.ai";
export const JEV_PATH = "/v1/systemone";
export const JEV_MODEL = "jev-latest";

export type EngineConfig = {
  engine: TriageEngineName;
  apiKey: string;
  /** The base URL; `TRIAGE_ENDPOINT` replaces the provider's only in the gates (door 4). */
  baseUrl: string;
  /**
   * Only for the spike on the owner's machine: the `ant auth login` profile `vision_llm` signs in
   * with in place of `apiKey`. The app never sets it; `triageEngineConfig` reads only the key.
   */
  profile?: string;
};

type Env = Record<string, string | undefined>;

const KEY_VARIABLE: Record<TriageEngineName, string> = {
  jev: "TYPESAFE_API_KEY",
  vision_llm: "ANTHROPIC_API_KEY",
};

/**
 * The environment's engine, or undefined when it has none: `TRIAGE_ENGINE` absent or another
 * value, or the key of the engine it names absent or empty (AC 11). Never refuses to start.
 */
export function triageEngineConfig(env: Env): EngineConfig | undefined {
  const engine = env.TRIAGE_ENGINE;
  if (engine !== "jev" && engine !== "vision_llm") return undefined;
  const apiKey = env[KEY_VARIABLE[engine]];
  if (!apiKey) return undefined;
  const baseUrl =
    env.TRIAGE_ENDPOINT ||
    (engine === "jev" ? JEV_BASE_URL : ANTHROPIC_BASE_URL);
  return { engine, apiKey, baseUrl };
}

/** Two probabilities from 0 to 1, as the engine gave them. */
export type TriageProbabilities = { blurry: number; eyesClosed: number };

const INSTRUCTIONS = {
  blurry:
    "Is this photo out of focus or blurred by motion, in the part that should be sharp? A portrait with its background blurred on purpose and its subject sharp is not.",
  eyesClosed:
    "Is any person in this photo caught with their eyes closed, mid-blink?",
};

function probability(value: unknown): number | undefined {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
    ? value
    : undefined;
}

function both(
  blurry: unknown,
  eyesClosed: unknown,
): TriageProbabilities | undefined {
  const b = probability(blurry);
  const e = probability(eyesClosed);
  return b === undefined || e === undefined
    ? undefined
    : { blurry: b, eyesClosed: e };
}

async function askVisionLlm(
  config: EngineConfig,
  image: Uint8Array,
): Promise<TriageProbabilities | undefined> {
  const client = new Anthropic({
    ...(config.profile
      ? { profile: config.profile }
      : { apiKey: config.apiKey }),
    baseURL: config.baseUrl,
    timeout: ENGINE_TIMEOUT_MS,
    maxRetries: 0,
  });
  const response = await client.messages.create({
    model: VISION_LLM_MODEL,
    max_tokens: 4000,
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            blurry: { type: "number" },
            eyesClosed: { type: "number" },
          },
          required: ["blurry", "eyesClosed"],
          additionalProperties: false,
        },
      },
    },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/jpeg",
              data: Buffer.from(image).toString("base64"),
            },
          },
          {
            type: "text",
            text: [
              "Answer two questions about this photo, each as a probability from 0 to 1.",
              `blurry: ${INSTRUCTIONS.blurry}`,
              `eyesClosed: ${INSTRUCTIONS.eyesClosed}`,
              "The photo carries a translucent watermark in its centre; ignore it.",
            ].join("\n"),
          },
        ],
      },
    ],
  });
  if (response.stop_reason !== "end_turn") return undefined;
  const text = response.content.find((block) => block.type === "text");
  if (text?.type !== "text") return undefined;
  const parsed: unknown = JSON.parse(text.text);
  if (typeof parsed !== "object" || parsed === null) return undefined;
  const answer = parsed as Record<string, unknown>;
  return both(answer.blurry, answer.eyesClosed);
}

async function askJev(
  config: EngineConfig,
  image: Uint8Array,
): Promise<TriageProbabilities | undefined> {
  const response = await fetch(new URL(JEV_PATH, config.baseUrl), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      model: JEV_MODEL,
      state: {
        image: {
          media_type: "image/jpeg",
          data: Buffer.from(image).toString("base64"),
        },
      },
      questions: {
        blurry: { type: "noul", instructions: INSTRUCTIONS.blurry },
        eyes_closed: { type: "noul", instructions: INSTRUCTIONS.eyesClosed },
      },
    }),
    signal: AbortSignal.timeout(ENGINE_TIMEOUT_MS),
  });
  if (!response.ok) return undefined;
  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null) return undefined;
  const answers = (body as { answers?: Record<string, { noul?: unknown }> })
    .answers;
  return both(answers?.blurry?.noul, answers?.eyes_closed?.noul);
}

/**
 * One call to the environment's engine with the image's JPEG bytes. Any failure - a status
 * outside 2xx, a refused connection, no answer in 20 s, an answer without both probabilities
 * in 0 to 1 - is no result, after that one attempt (AC 9).
 */
export async function askEngine(
  config: EngineConfig,
  image: Uint8Array,
): Promise<TriageProbabilities | undefined> {
  try {
    return config.engine === "jev"
      ? await askJev(config, image)
      : await askVisionLlm(config, image);
  } catch {
    return undefined;
  }
}
