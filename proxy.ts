import { NextResponse, type NextRequest } from "next/server";
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";

const API_PROXY_RATE_LIMIT = 100;
const API_PROXY_RATE_WINDOW_MS = 60_000;

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const clientIp = extractClientIp(request.headers);
    const rate = consumeRateLimit({
      key: `api-proxy:${clientIp}`,
      limit: API_PROXY_RATE_LIMIT,
      windowMs: API_PROXY_RATE_WINDOW_MS,
    });
    const rateHeaders = buildRateLimitHeaders(rate);

    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many API requests. Please retry shortly." },
        { status: 429, headers: rateHeaders },
      );
    }

    const response = NextResponse.next();
    for (const [key, value] of Object.entries(rateHeaders)) {
      response.headers.set(key, value);
    }
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
