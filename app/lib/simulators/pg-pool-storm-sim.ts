export type PgPoolStatus =
  | "healthy"
  | "pool_queuing"
  | "connection_storm"
  | "wal_bloat_critical";

export interface PgPoolSimParams {
  readonly serverlessConcurrency: number;
  readonly maxConnections: number;
  readonly pgbouncerPoolSize: number;
  readonly pgbouncerEnabled: boolean;
  readonly avgQueryMs: number;
  readonly writeQps: number;
  readonly autovacuumEnabled: boolean;
}

export interface PgPoolSimTickResult {
  readonly tickSec: number;
  readonly activeDbConnections: number;
  readonly queuedRequests: number;
  readonly effectiveP99Ms: number;
  readonly deadTupleRatioPct: number;
  readonly walBacklogMb: number;
  readonly status: PgPoolStatus;
  readonly rejectedConnectionsPerSec: number;
}

export interface PgPoolSimPreset {
  readonly id: "healthy" | "crisis" | "fixed";
  readonly name: string;
  readonly params: PgPoolSimParams;
}

export const PG_POOL_PRESETS: readonly PgPoolSimPreset[] = [
  {
    id: "healthy",
    name: "Healthy Baseline",
    params: {
      serverlessConcurrency: 40,
      maxConnections: 100,
      pgbouncerPoolSize: 25,
      pgbouncerEnabled: true,
      avgQueryMs: 12,
      writeQps: 120,
      autovacuumEnabled: true,
    },
  },
  {
    id: "crisis",
    name: "Crisis: 400 Serverless Lambdas + No PgBouncer",
    params: {
      serverlessConcurrency: 400,
      maxConnections: 100,
      pgbouncerPoolSize: 25,
      pgbouncerEnabled: false,
      avgQueryMs: 25,
      writeQps: 450,
      autovacuumEnabled: false,
    },
  },
  {
    id: "fixed",
    name: "Fixed: PgBouncer Transaction Pool + Autovacuum",
    params: {
      serverlessConcurrency: 400,
      maxConnections: 100,
      pgbouncerPoolSize: 25,
      pgbouncerEnabled: true,
      avgQueryMs: 18,
      writeQps: 450,
      autovacuumEnabled: true,
    },
  },
] as const;

const finiteOr = (v: number, fallback: number): number =>
  Number.isFinite(v) ? v : fallback;
const clamp = (v: number, min: number, max: number): number =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;
const round1 = (v: number): number => Math.round(v * 10) / 10;

export function sanitizePgPoolParams(raw: PgPoolSimParams): PgPoolSimParams {
  return {
    serverlessConcurrency: Math.round(clamp(finiteOr(raw.serverlessConcurrency, 0), 0, 10000)),
    maxConnections: Math.round(clamp(finiteOr(raw.maxConnections, 100), 1, 5000)),
    pgbouncerPoolSize: Math.round(clamp(finiteOr(raw.pgbouncerPoolSize, 25), 1, 2000)),
    pgbouncerEnabled: Boolean(raw.pgbouncerEnabled),
    avgQueryMs: clamp(finiteOr(raw.avgQueryMs, 10), 1, 30000),
    writeQps: clamp(finiteOr(raw.writeQps, 0), 0, 50000),
    autovacuumEnabled: Boolean(raw.autovacuumEnabled),
  };
}

export function createInitialPgPoolTick(): PgPoolSimTickResult {
  return {
    tickSec: 0,
    activeDbConnections: 0,
    queuedRequests: 0,
    effectiveP99Ms: 0,
    deadTupleRatioPct: 0,
    walBacklogMb: 0,
    status: "healthy",
    rejectedConnectionsPerSec: 0,
  };
}

export function stepPgPoolSimulation(
  prev: PgPoolSimTickResult,
  rawParams: PgPoolSimParams,
): PgPoolSimTickResult {
  const params = sanitizePgPoolParams(rawParams);
  const tickSec = Math.max(0, Math.floor(finiteOr(prev.tickSec, 0))) + 1;
  const prevDeadTuple = clamp(finiteOr(prev.deadTupleRatioPct, 0), 0, 95);
  const prevWalMb = Math.max(0, finiteOr(prev.walBacklogMb, 0));

  let activeDbConnections = 0;
  let queuedRequests = 0;
  let rejectedConnectionsPerSec = 0;
  let baseP99Ms = 0;

  if (params.pgbouncerEnabled) {
    const cap = Math.min(params.pgbouncerPoolSize, params.maxConnections);
    activeDbConnections = Math.min(params.serverlessConcurrency, cap);
    queuedRequests = Math.max(0, params.serverlessConcurrency - cap);
    const queueWaitMs = cap > 0 ? Math.round((queuedRequests / cap) * params.avgQueryMs) : 0;
    baseP99Ms = Math.round(params.avgQueryMs * 1.4 + queueWaitMs);
  } else {
    activeDbConnections = Math.min(params.serverlessConcurrency, params.maxConnections);
    rejectedConnectionsPerSec = Math.max(0, params.serverlessConcurrency - params.maxConnections);
    const excessRatio = Math.max(0, (params.serverlessConcurrency - params.maxConnections * 0.5) / 35);
    baseP99Ms = Math.round(params.avgQueryMs * 1.5 * Math.pow(1.6, Math.min(10, excessRatio)));
  }

  let deadTupleRatioPct = prevDeadTuple;
  let walBacklogMb = prevWalMb;
  if (!params.autovacuumEnabled && params.writeQps > 0) {
    deadTupleRatioPct = round1(clamp(prevDeadTuple + clamp(params.writeQps / 40, 1.5, 18), 0, 95));
    const walDelta = Math.max(4, round1(params.writeQps * 0.12 * (1 + deadTupleRatioPct / 50)));
    walBacklogMb = round1(prevWalMb + walDelta);
  } else if (params.autovacuumEnabled) {
    deadTupleRatioPct = round1(Math.max(params.writeQps > 0 ? 2 : 0, prevDeadTuple - 12));
    walBacklogMb = round1(Math.max(params.writeQps > 0 ? 16 : 0, prevWalMb * 0.55));
  }

  const effectiveP99Ms = Math.round(baseP99Ms * (1 + (deadTupleRatioPct / 100) * 1.5));
  let status: PgPoolStatus = "healthy";
  if (!params.pgbouncerEnabled && params.serverlessConcurrency > params.maxConnections) {
    status = "connection_storm";
  } else if (deadTupleRatioPct >= 50 || walBacklogMb >= 1024) {
    status = "wal_bloat_critical";
  } else if (queuedRequests > 0) {
    status = "pool_queuing";
  }

  return {
    tickSec,
    activeDbConnections,
    queuedRequests,
    effectiveP99Ms,
    deadTupleRatioPct,
    walBacklogMb,
    status,
    rejectedConnectionsPerSec,
  };
}
