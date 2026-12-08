import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client.ts";
import { requestPreview } from "@/lib/preview.ts";
import { getStorage } from "@/lib/storage.ts";
import { currentSession } from "../../../../../../request.ts";

/** Makes the photo's preview once its original is in the bucket (AC 39 to AC 44). */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; photoId: string }> },
) {
  const { id, photoId } = await params;
  const session = await currentSession();
  if (!session)
    return NextResponse.redirect(new URL("/login", request.url), 303);
  const reply = await requestPreview(
    getDb(),
    getStorage(),
    session.photographerId,
    id,
    photoId,
  );
  return NextResponse.json(reply.body, { status: reply.status });
}
