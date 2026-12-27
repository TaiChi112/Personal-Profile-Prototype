import { describe, expect, test } from "bun:test";
import {
  EPOLL_PRESETS,
  type EpollSimParams,
  createInitialEpollTick,
  stepEpollSimulation,
} from "../lib/simulators/epoll-fd-sim";
import {
  PG_POOL_PRESETS,
  type PgPoolSimParams,
  createInitialPgPoolTick,
  stepPgPoolSimulation,
} from "../lib/simulators/pg-pool-storm-sim";

function assertFiniteNumbers(record: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "number") {
      expect(Number.isFinite(value)).toBe(true);
      expect(Number.isNaN(value)).toBe(false);
    } else if (key === "") {
      throw new Error("Unexpected empty key");
    }
  }
}

describe("epoll-fd-sim", () => {
  test("is strictly deterministic for identical inputs", () => {
    const preset = EPOLL_PRESETS[1].params;
    const a = stepEpollSimulation(createInitialEpollTick(), preset);
    const b = stepEpollSimulation(createInitialEpollTick(), preset);
    expect(a).toEqual(b);
  });

  test("crisis preset hits emfile_exhausted within 5 ticks and fixed recovers cleanly", () => {
    const crisis = EPOLL_PRESETS.find((p) => p.id === "crisis");
    const fixed = EPOLL_PRESETS.find((p) => p.id === "fixed");
    expect(crisis).toBeDefined();
    expect(fixed).toBeDefined();
    if (!crisis || !fixed) return;

    let state = createInitialEpollTick();
    for (let i = 0; i < 5; i += 1) {
      state = stepEpollSimulation(state, crisis.params);
    }

    expect(
      state.errorState === "emfile_exhausted" ||
        state.errorState === "ephemeral_port_exhausted",
    ).toBe(true);
    expect(state.droppedRequestsPerSec).toBeGreaterThan(0);

    const recovered = stepEpollSimulation(state, fixed.params);
    expect(recovered.errorState).toBe("healthy");
    expect(recovered.droppedRequestsPerSec).toBe(0);
    expect(recovered.timeWaitSockets).toBe(0);
  });

  test("raising ulimit without keep-alive still exhausts ephemeral ports", () => {
    const params: EpollSimParams = {
      incomingRps: 650,
      ulimitNofile: 65535,
      ephemeralPortRange: 28232,
      upstreamLatencyMs: 400,
      keepAliveEnabled: false,
      timeWaitSec: 60,
    };

    let state = createInitialEpollTick();
    for (let i = 0; i < 50; i += 1) {
      state = stepEpollSimulation(state, params);
    }

    expect(state.errorState).toBe("ephemeral_port_exhausted");
    expect(state.droppedRequestsPerSec).toBeGreaterThan(0);
  });

  test("clamps zero, negative, NaN, and Infinity inputs without producing NaN/Infinity", () => {
    const badInputs: EpollSimParams[] = [
      {
        incomingRps: 0,
        ulimitNofile: 0,
        ephemeralPortRange: 0,
        upstreamLatencyMs: 0,
        keepAliveEnabled: false,
        timeWaitSec: 0,
      },
      {
        incomingRps: -500,
        ulimitNofile: -10,
        ephemeralPortRange: -100,
        upstreamLatencyMs: -20,
        keepAliveEnabled: true,
        timeWaitSec: -5,
      },
      {
        incomingRps: Number.NaN,
        ulimitNofile: Number.POSITIVE_INFINITY,
        ephemeralPortRange: Number.NEGATIVE_INFINITY,
        upstreamLatencyMs: Number.NaN,
        keepAliveEnabled: false,
        timeWaitSec: Number.POSITIVE_INFINITY,
      },
    ];

    for (const input of badInputs) {
      const result = stepEpollSimulation(createInitialEpollTick(), input);
      assertFiniteNumbers(result as unknown as Record<string, unknown>);
      expect(result.fdUtilizationPct).toBeGreaterThanOrEqual(0);
      expect(result.fdUtilizationPct).toBeLessThanOrEqual(100);
      expect(result.portUtilizationPct).toBeGreaterThanOrEqual(0);
      expect(result.portUtilizationPct).toBeLessThanOrEqual(100);
    }
  });
});

describe("pg-pool-storm-sim", () => {
  test("is strictly deterministic for identical inputs", () => {
    const preset = PG_POOL_PRESETS[1].params;
    const a = stepPgPoolSimulation(createInitialPgPoolTick(), preset);
    const b = stepPgPoolSimulation(createInitialPgPoolTick(), preset);
    expect(a).toEqual(b);
  });

  test("400 workers without PgBouncer triggers connection_storm; PgBouncer caps active connections", () => {
    const crisis = PG_POOL_PRESETS.find((p) => p.id === "crisis");
    const fixed = PG_POOL_PRESETS.find((p) => p.id === "fixed");
    expect(crisis).toBeDefined();
    expect(fixed).toBeDefined();
    if (!crisis || !fixed) return;

    const storm = stepPgPoolSimulation(createInitialPgPoolTick(), crisis.params);
    expect(storm.status).toBe("connection_storm");
    expect(storm.activeDbConnections).toBe(100);
    expect(storm.rejectedConnectionsPerSec).toBe(300);

    const pooled = stepPgPoolSimulation(storm, fixed.params);
    expect(pooled.activeDbConnections).toBeLessThanOrEqual(
      fixed.params.pgbouncerPoolSize,
    );
    expect(pooled.rejectedConnectionsPerSec).toBe(0);
    expect(pooled.queuedRequests).toBe(375);
    expect(pooled.status).toBe("pool_queuing");
  });

  test("disabling autovacuum monotonically grows dead tuples and WAL backlog past critical", () => {
    const bloatParams: PgPoolSimParams = {
      serverlessConcurrency: 20,
      maxConnections: 100,
      pgbouncerPoolSize: 25,
      pgbouncerEnabled: true,
      avgQueryMs: 15,
      writeQps: 450,
      autovacuumEnabled: false,
    };

    let state = createInitialPgPoolTick();
    let prevDead = -1;
    let prevWal = -1;

    for (let i = 0; i < 6; i += 1) {
      state = stepPgPoolSimulation(state, bloatParams);
      expect(state.deadTupleRatioPct).toBeGreaterThan(prevDead);
      expect(state.walBacklogMb).toBeGreaterThan(prevWal);
      prevDead = state.deadTupleRatioPct;
      prevWal = state.walBacklogMb;
    }

    expect(state.status).toBe("wal_bloat_critical");

    const recovered = stepPgPoolSimulation(state, {
      ...bloatParams,
      autovacuumEnabled: true,
    });
    expect(recovered.deadTupleRatioPct).toBeLessThan(state.deadTupleRatioPct);
    expect(recovered.walBacklogMb).toBeLessThan(state.walBacklogMb);
  });

  test("clamps zero, negative, NaN, and Infinity inputs without producing NaN/Infinity", () => {
    const badInputs: PgPoolSimParams[] = [
      {
        serverlessConcurrency: 0,
        maxConnections: 0,
        pgbouncerPoolSize: 0,
        pgbouncerEnabled: true,
        avgQueryMs: 0,
        writeQps: 0,
        autovacuumEnabled: true,
      },
      {
        serverlessConcurrency: -100,
        maxConnections: -50,
        pgbouncerPoolSize: -10,
        pgbouncerEnabled: false,
        avgQueryMs: -25,
        writeQps: -300,
        autovacuumEnabled: false,
      },
      {
        serverlessConcurrency: Number.NaN,
        maxConnections: Number.POSITIVE_INFINITY,
        pgbouncerPoolSize: Number.NEGATIVE_INFINITY,
        pgbouncerEnabled: true,
        avgQueryMs: Number.NaN,
        writeQps: Number.POSITIVE_INFINITY,
        autovacuumEnabled: false,
      },
    ];

    for (const input of badInputs) {
      const result = stepPgPoolSimulation(createInitialPgPoolTick(), input);
      assertFiniteNumbers(result as unknown as Record<string, unknown>);
      expect(result.deadTupleRatioPct).toBeGreaterThanOrEqual(0);
      expect(result.deadTupleRatioPct).toBeLessThanOrEqual(100);
      expect(result.walBacklogMb).toBeGreaterThanOrEqual(0);
    }
  });
});
