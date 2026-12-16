import type { CookieOptions } from "hono/utils/cookie";

function isLocalhost(headers: Headers): boolean {
  const host = (headers.get("host") || "").toLowerCase();
  return (
    host === "localhost" ||
    host.startsWith("localhost:") ||
    host === "127.0.0.1" ||
    host.startsWith("127.0.0.1:") ||
    host === "[::1]" ||
    host.startsWith("[::1]:") ||
    host === ""
  );
}

export function getSessionCookieOptions(headers: Headers): CookieOptions {
  const forwardedProto = (headers.get("x-forwarded-proto") || "").toLowerCase();
  const isHttps = forwardedProto === "https";
  const localhost = isLocalhost(headers) && !isHttps;

  return {
    httpOnly: true,
    path: "/",
    sameSite: localhost ? "Lax" : "None",
    secure: !localhost,
  };
}
