import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";

/**
 * The engine of the gates (door 4, AD-044): an HTTP server outside the app that answers
 * `POST /v1/messages` (Anthropic) and `POST /v1/systemone` (TypeSafe) in each provider's format.
 * What it answers is chosen by the image it receives, so a gate picks the outcome per photo.
 */

/** What the substitute does with one image. */
export type Outcome =
  | {
      kind: "answer";
      /** A field left out is left out of the answer (an answer out of format). */
      blurry?: number;
      eyesClosed?: number;
      delayMs?: number;
    }
  | { kind: "status"; status: number }
  | { kind: "raw"; body: string };

/**
 * The default choice, by the colour of the image's top-left pixel, which the centred watermark
 * of F3 never covers: a gate uploads a photo of one solid colour to pick the outcome.
 */
export const COLOURS = {
  /** blurry only */
  red: [220, 30, 30],
  /** eyes closed only */
  blue: [30, 30, 220],
  /** both signals */
  magenta: [220, 30, 220],
  /** no signal */
  green: [30, 200, 30],
  /** the engine answers `500` */
  black: [10, 10, 10],
  /** the answer arrives at 21 s */
  white: [245, 245, 245],
  /** an answer without `eyesClosed` */
  yellow: [230, 220, 30],
} as const satisfies Record<string, readonly [number, number, number]>;
export type Colour = keyof typeof COLOURS;

const BY_COLOUR: Record<Colour, Outcome> = {
  red: { kind: "answer", blurry: 0.97, eyesClosed: 0.02 },
  blue: { kind: "answer", blurry: 0.03, eyesClosed: 0.96 },
  magenta: { kind: "answer", blurry: 0.95, eyesClosed: 0.94 },
  green: { kind: "answer", blurry: 0.04, eyesClosed: 0.03 },
  black: { kind: "status", status: 500 },
  white: { kind: "answer", blurry: 0.04, eyesClosed: 0.03, delayMs: 21_000 },
  yellow: { kind: "answer", blurry: 0.4 },
};

/** The nearest colour of `COLOURS` to the image's top-left pixel. */
export async function colourOf(image: Uint8Array): Promise<Colour> {
  const { data } = await sharp(image)
    .extract({ left: 0, top: 0, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let best: Colour = "green";
  let distance = Number.POSITIVE_INFINITY;
  for (const [name, rgb] of Object.entries(COLOURS) as [
    Colour,
    readonly number[],
  ][]) {
    const d = rgb.reduce((sum, c, i) => sum + (c - data[i]) ** 2, 0);
    if (d < distance) {
      distance = d;
      best = name;
    }
  }
  return best;
}

export async function outcomeByColour(image: Uint8Array): Promise<Outcome> {
  return BY_COLOUR[await colourOf(image)];
}

export type Received = {
  path: string;
  headers: IncomingMessage["headers"];
  body: Record<string, unknown>;
  /** The image the request carried, decoded from its base64. */
  image: Uint8Array;
};

export type TriageSubstituteOptions = {
  host?: string;
  port?: number;
  /** Chooses the outcome for each request; by default `outcomeByColour`. */
  decide?: (
    image: Uint8Array,
    received: Received,
  ) => Outcome | Promise<Outcome>;
  /** Added to every answer, so a gate can see requests in flight. */
  minDelayMs?: number;
};

export type TriageSubstitute = {
  url: string;
  /** Every request received, in order of arrival. */
  received: Received[];
  /** The most requests it held at once. */
  maxInFlight(): number;
  close(): Promise<void>;
};

function imageOf(path: string, body: Record<string, unknown>): Uint8Array {
  let data: unknown;
  if (path === "/v1/messages") {
    const messages = body.messages as
      | { content?: { type?: string; source?: { data?: unknown } }[] }[]
      | undefined;
    data = messages?.[0]?.content?.find((block) => block.type === "image")
      ?.source?.data;
  } else {
    data = (body.state as { image?: { data?: unknown } } | undefined)?.image
      ?.data;
  }
  return typeof data === "string"
    ? new Uint8Array(Buffer.from(data, "base64"))
    : new Uint8Array();
}

function anthropicAnswer(fields: Record<string, number>): unknown {
  return {
    id: "msg_substituto",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content: [{ type: "text", text: JSON.stringify(fields) }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 1200, output_tokens: 20 },
  };
}

function jevAnswer(fields: Record<string, number>): unknown {
  const answers: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(fields)) {
    answers[name === "eyesClosed" ? "eyes_closed" : name] = {
      type: "noul",
      noul: value,
      probabilities: { true: value, false: 1 - value },
    };
  }
  return { model: "jev-latest", usage: {}, answers };
}

export async function startTriageSubstitute(
  options: TriageSubstituteOptions = {},
): Promise<TriageSubstitute> {
  const received: Received[] = [];
  const decide = options.decide ?? ((image) => outcomeByColour(image));
  const timers = new Set<NodeJS.Timeout>();
  let inFlight = 0;
  let maxInFlight = 0;
  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        resolve();
      }, ms);
      timers.add(timer);
    });

  const server = createServer(async (request, response) => {
    const path = (request.url ?? "/").split("?")[0];
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    if (
      request.method !== "POST" ||
      (path !== "/v1/messages" && path !== "/v1/systemone")
    ) {
      response.writeHead(404).end();
      return;
    }
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    try {
      let body: Record<string, unknown> = {};
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {}
      const entry: Received = {
        path,
        headers: request.headers,
        body,
        image: imageOf(path, body),
      };
      received.push(entry);
      const outcome = await decide(entry.image, entry);
      await wait(
        (outcome.kind === "answer" ? (outcome.delayMs ?? 0) : 0) +
          (options.minDelayMs ?? 0),
      );
      if (response.destroyed) return;
      if (outcome.kind === "status") {
        response
          .writeHead(outcome.status, { "Content-Type": "application/json" })
          .end(
            JSON.stringify({
              type: "error",
              error: { type: "api_error", message: "substituto" },
            }),
          );
      } else if (outcome.kind === "raw") {
        response
          .writeHead(200, { "Content-Type": "application/json" })
          .end(outcome.body);
      } else {
        const fields: Record<string, number> = {};
        if (outcome.blurry !== undefined) fields.blurry = outcome.blurry;
        if (outcome.eyesClosed !== undefined)
          fields.eyesClosed = outcome.eyesClosed;
        response
          .writeHead(200, { "Content-Type": "application/json" })
          .end(
            JSON.stringify(
              path === "/v1/messages"
                ? anthropicAnswer(fields)
                : jevAnswer(fields),
            ),
          );
      }
    } finally {
      inFlight -= 1;
    }
  });
  await new Promise<void>((resolve) =>
    server.listen(options.port ?? 0, options.host ?? "127.0.0.1", resolve),
  );
  const address = server.address() as AddressInfo;
  return {
    url: `http://${options.host ?? "127.0.0.1"}:${address.port}`,
    received,
    maxInFlight: () => maxInFlight,
    close: () =>
      new Promise<void>((resolve, reject) => {
        for (const timer of timers) clearTimeout(timer);
        server.closeAllConnections();
        server.close((e) => (e ? reject(e) : resolve()));
      }),
  };
}
