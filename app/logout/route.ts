import { SESSION_COOKIE } from "@/lib/session.ts";

/** "Sair": the session cookie is dropped and the photographer goes back to the Login. */
export function POST() {
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/login",
      "Set-Cookie": `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    },
  });
}
