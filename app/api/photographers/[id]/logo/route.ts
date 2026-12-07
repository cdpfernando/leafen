import { connection } from "next/server";
import { getLogo } from "@/lib/brand.ts";
import { getDb } from "@/lib/db/client.ts";

/**
 * The photographer's logo, with no login: the client gallery (F5) shows it (door 7). `no-cache`
 * and an ETag from `updated_at`: a browser revalidates every time and never keeps an old logo.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await connection();
  const { id } = await params;
  const logo = await getLogo(getDb(), id);
  if (!logo) return new Response("Logo não encontrado", { status: 404 });
  const headers = { ETag: logo.etag, "Cache-Control": "no-cache" };
  const sent = request.headers.get("if-none-match");
  if (sent?.split(",").some((tag) => tag.trim() === logo.etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(Buffer.from(logo.content), {
    status: 200,
    headers: { ...headers, "Content-Type": "image/png" },
  });
}
