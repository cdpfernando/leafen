import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client.ts";
import { registerPhoto } from "@/lib/photos.ts";
import { getStorage } from "@/lib/storage.ts";
import { currentSession } from "../../../../request.ts";

/** Registers one file of a batch and hands back its upload URL (AC 24 to AC 29, AC 32). */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await currentSession();
  if (!session)
    return NextResponse.redirect(new URL("/login", request.url), 303);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = undefined;
  }
  const reply = await registerPhoto(
    getDb(),
    getStorage(),
    session.photographerId,
    id,
    body,
  );
  return NextResponse.json(reply.body, { status: reply.status });
}
