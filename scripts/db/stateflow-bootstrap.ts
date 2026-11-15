import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import {
  isStrictDbMode,
  redactDatabaseCredentials,
} from "../../app/lib/platform/resilientRepo";
import {
  probeStateFlowDatabaseHealth,
  REQUIRED_STATEFLOW_TABLES,
  type StateFlowHealthPrismaLike,
} from "../../app/lib/stateflow/dbHealth";
import type { PrismaGovernanceClientLike } from "../../app/lib/stateflow/prismaGovernanceAdapter";
import type { PrismaStateFlowClientLike } from "../../app/lib/stateflow/workflowRepository";
import { seedStateFlowPresetsAndWorkspaces } from "./seed-stateflow";

function printSnapshot(
  label: string,
  snapshot: Awaited<ReturnType<typeof probeStateFlowDatabaseHealth>>,
): void {
  console.log(
    `[stateflow-db:${label}] status=${snapshot.status} storage=${snapshot.storageMode} strict=${snapshot.strictMode}`,
  );
  console.log(
    `  configured=${snapshot.configured} connected=${snapshot.connected} schemaReady=${snapshot.schemaReady} tables=${snapshot.presentTables.length}/${REQUIRED_STATEFLOW_TABLES.length} latencyMs=${snapshot.latencyMs ?? "n/a"}`,
  );
  if (snapshot.counts) {
    console.log(
      `  counts: workflows=${snapshot.counts.workflows}, workspaces=${snapshot.counts.workspaces}, members=${snapshot.counts.members}, reviews=${snapshot.counts.reviews}, audits=${snapshot.counts.auditEvents}`,
    );
  }
  if (snapshot.missingTables.length > 0) {
    console.log(`  missingTables: ${snapshot.missingTables.join(", ")}`);
  }
  if (snapshot.degradedReason) {
    console.log(
      `  reason: ${redactDatabaseCredentials(snapshot.degradedReason)}`,
    );
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const isDoctorOnly = args.has("--doctor");
  const isStrictFlag = args.has("--strict") || isStrictDbMode();

  const rawPrisma = new PrismaClient();
  const healthPrisma = rawPrisma as unknown as StateFlowHealthPrismaLike;

  try {
    const initial = await probeStateFlowDatabaseHealth({
      prismaClient: healthPrisma,
      strictMode: isStrictFlag,
    });
    printSnapshot(isDoctorOnly ? "doctor" : "precheck", initial);

    if (isDoctorOnly) {
      if (isStrictFlag && initial.status !== "ready") {
        process.exitCode = 1;
      }
      return;
    }

    if (!initial.configured) {
      console.log(
        "[stateflow-db:bootstrap] DATABASE_URL is not configured. Copy .env.example to .env and start Docker PostgreSQL (bun run db:up) to provision live storage.",
      );
      if (isStrictFlag) {
        process.exitCode = 1;
      }
      return;
    }

    if (!initial.connected) {
      console.warn(
        "[stateflow-db:bootstrap] PostgreSQL is unreachable. Ensure local DB is running (bun run db:up) or verify DATABASE_URL.",
      );
      if (isStrictFlag) {
        process.exitCode = 1;
      }
      return;
    }

    console.log(
      "[stateflow-db:bootstrap] Pushing Prisma schema to PostgreSQL...",
    );
    const pushResult = spawnSync(
      "bunx",
      ["prisma", "db", "push", "--skip-generate"],
      {
        stdio: "inherit",
        env: process.env,
      },
    );
    if (pushResult.status !== 0) {
      console.error(
        `[stateflow-db:bootstrap] prisma db push exited with code ${pushResult.status ?? 1}.`,
      );
      process.exitCode = 1;
      return;
    }

    const seedPrisma = rawPrisma as unknown as PrismaClient &
      PrismaStateFlowClientLike &
      PrismaGovernanceClientLike;
    await seedStateFlowPresetsAndWorkspaces(seedPrisma);

    const verified = await probeStateFlowDatabaseHealth({
      prismaClient: healthPrisma,
      strictMode: isStrictFlag,
    });
    printSnapshot("verified", verified);

    if (isStrictFlag && verified.status !== "ready") {
      process.exitCode = 1;
    }
  } finally {
    await rawPrisma.$disconnect().catch(() => {});
  }
}

main().catch((err) => {
  console.error(
    "[stateflow-db] Fatal error:",
    redactDatabaseCredentials(err instanceof Error ? err.message : String(err)),
  );
  process.exitCode = 1;
});
