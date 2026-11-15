import { NextResponse } from "next/server";
import { buildPlatformHeaders } from "@/app/lib/platform/problem";
import { probeStateFlowDatabaseHealth } from "@/app/lib/stateflow/dbHealth";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await probeStateFlowDatabaseHealth();
  return NextResponse.json(snapshot, {
    status: snapshot.httpStatus,
    headers: buildPlatformHeaders({
      versionHeaderName: "X-StateFlow-API-Version",
      storageHeaderName: "X-StateFlow-Storage",
      storageMode: snapshot.storageMode,
      extra: {
        "X-StateFlow-Strict-DB": snapshot.strictMode ? "true" : "false",
        "X-StateFlow-Schema-Ready": snapshot.schemaReady ? "true" : "false",
      },
    }),
  });
}
