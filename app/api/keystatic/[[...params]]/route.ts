import { NextResponse } from "next/server";
import { makeRouteHandler } from "@keystatic/next/route-handler";
import { requireAdminSession } from "@/app/lib/require-admin-session";
import config, { isKeystaticRuntimeAvailable } from "../../../../keystatic.config";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

let cachedHandler: ReturnType<typeof makeRouteHandler> | null = null;

function getKeystaticHandler(): ReturnType<typeof makeRouteHandler> {
  if (!cachedHandler) {
    cachedHandler = makeRouteHandler({ config });
  }
  return cachedHandler;
}

async function guardKeystaticApi(): Promise<NextResponse | null> {
  if (!isKeystaticRuntimeAvailable()) {
    return NextResponse.json(
      {
        error:
          "Keystatic CMS is disabled in production because KEYSTATIC_GITHUB_CLIENT_ID is not configured.",
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const authError = await requireAdminSession();
  if (authError !== null) {
    authError.headers.set("Cache-Control", NO_STORE_HEADERS["Cache-Control"]);
    return authError;
  }

  return null;
}

export async function GET(request: Request): Promise<Response> {
  const denied = await guardKeystaticApi();
  if (denied) {
    return denied;
  }
  return getKeystaticHandler().GET(request);
}

export async function POST(request: Request): Promise<Response> {
  const denied = await guardKeystaticApi();
  if (denied) {
    return denied;
  }
  return getKeystaticHandler().POST(request);
}
