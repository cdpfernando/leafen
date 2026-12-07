import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/client.ts";
import { hasInvites } from "@/lib/invites.ts";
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
    // Until F3 lists the jobs, the dashboard opens on the brand. A page load (it accepts HTML) gets
    // the HTTP 303; the client router's own fetches follow the page's redirect() instead, since a
    // 303 under them leaves the address bar on /dashboard.
    const accepts = request.headers.get("accept") ?? "";
    const isDocument = path === "/dashboard" && accepts.includes("text/html");
    const response = isDocument
      ? seeOther(request, "/dashboard/brand")
      : NextResponse.next();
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
