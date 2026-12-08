import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/client.ts";
import { hasInvites } from "@/lib/invites.ts";
import { findDraftJob } from "@/lib/jobs.ts";
import {
  loadSession,
  SESSION_COOKIE,
  sealSession,
  sessionCookieOptions,
  sessionSecret,
} from "@/lib/session.ts";

function seeOther(request: NextRequest, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, request.url), 303);
}

/**
 * The door of `/dashboard` (AC 23): every request is checked against the database, and a page
 * load or a form send gets the cookie resealed for another 30 days (AC 22). Sign-up and reset do not exist with
 * no `INVITES`, and that is answered before anything reads the database (AC 11).
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const path = request.nextUrl.pathname;
  if (
    (path === "/signup" || path === "/reset-password") &&
    !hasInvites(process.env.INVITES)
  ) {
    return new NextResponse("Página não encontrada", { status: 404 });
  }

  const seal = request.cookies.get(SESSION_COOKIE)?.value;
  const secret = sessionSecret();
  const session = seal ? await loadSession(getDb(), seal, secret) : undefined;

  if (path === "/dashboard" || path.startsWith("/dashboard/")) {
    if (!session) {
      const response = seeOther(request, "/login");
      if (seal) response.cookies.delete(SESSION_COOKIE);
      return response;
    }
    // A job of another photographer, one that does not exist, an id that is not a uuid or a job
    // past `draft` answer 404 on every route under it, pages, actions and JSON alike (F3, AC 20).
    // The page's own notFound() would arrive after the layout started streaming, with a 200.
    const jobId = /^\/dashboard\/jobs\/([^/]+)/.exec(path)?.[1];
    if (
      jobId &&
      jobId !== "new" &&
      !(await findDraftJob(getDb(), session.photographerId, jobId))
    ) {
      return new NextResponse("Página não encontrada", { status: 404 });
    }
    const accepts = request.headers.get("accept") ?? "";
    const response = NextResponse.next();
    // Renewed on a page load and on a form send, never on a prefetch: a prefetch still in flight
    // when she uses "Sair" would write the cookie back (AC 22, settled mid-build).
    const renews = accepts.includes("text/html") || request.method === "POST";
    if (renews) {
      response.cookies.set(
        SESSION_COOKIE,
        await sealSession(session, secret),
        sessionCookieOptions(
          request.headers.get("x-forwarded-host") ??
            request.headers.get("host"),
        ),
      );
    }
    return response;
  }

  if (session && (path === "/login" || path === "/signup"))
    return seeOther(request, "/dashboard");
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/signup",
    "/reset-password",
    "/dashboard",
    "/dashboard/:path*",
  ],
};
