import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const MAX_API_CONTENT_LENGTH = 6 * 1024 * 1024; // 6 MB hard cap

function isPublicCacheableApi(pathname: string): boolean {
  return (
    pathname.startsWith("/api/media/") ||
    pathname === "/api/home" ||
    pathname === "/api/settings" ||
    pathname === "/api/restaurants/status"
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const method = request.method.toUpperCase();

  // 1. Edge-level DoS & CSRF Protection for all state-changing API routes
  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(method)) {
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const len = Number(contentLengthHeader);
      if (Number.isFinite(len) && len > MAX_API_CONTENT_LENGTH) {
        return NextResponse.json(
          { error: "Request payload too large." },
          { status: 413 }
        );
      }
    }

    // Allow authenticated server-to-server cron calls using Bearer token
    const isBearerCron =
      pathname.startsWith("/api/cron/") &&
      Boolean(request.headers.get("authorization")?.startsWith("Bearer "));

    if (!isBearerCron) {
      const fetchSite = request.headers.get("sec-fetch-site");
      if (fetchSite === "cross-site") {
        return NextResponse.json(
          { error: "Cross-site request blocked." },
          { status: 403 }
        );
      }

      const origin = request.headers.get("origin");
      const requestHost =
        request.headers.get("x-forwarded-host")?.split(",")[0].trim() ||
        request.headers.get("host")?.trim() ||
        request.nextUrl.host;

      if (origin && requestHost) {
        try {
          const originHost = new URL(origin).host.toLowerCase();
          if (originHost !== requestHost.toLowerCase()) {
            return NextResponse.json(
              { error: "Invalid request origin." },
              { status: 403 }
            );
          }
        } catch {
          return NextResponse.json(
            { error: "Invalid request origin." },
            { status: 403 }
          );
        }
      }
    }
  }

  const response = NextResponse.next();

  // 2. Prevent search indexing & proxy caching of Admin, Partner, and private API routes
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/partner") ||
    pathname.startsWith("/api/")
  ) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    if (!isPublicCacheableApi(pathname)) {
      response.headers.set(
        "Cache-Control",
        "private, no-cache, no-store, max-age=0, must-revalidate"
      );
    }
  }

  return response;
}

export const config = {
  matcher: ["/api/:path*", "/admin/:path*", "/partner/:path*"],
};
