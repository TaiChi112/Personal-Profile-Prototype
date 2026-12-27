"use client";

import { useEffect, useId, useState } from "react";
import { AlertBanner, Badge, type BadgeVariant, Button, Card, cn } from "@/app/components/primitives";
import {
  PG_POOL_PRESETS,
  type PgPoolSimParams,
  type PgPoolSimTickResult,
  type PgPoolStatus,
  createInitialPgPoolTick,
  stepPgPoolSimulation,
} from "@/app/lib/simulators/pg-pool-storm-sim";

export interface PostgresPoolStormSimulatorProps {
  locale?: "en" | "th";
}

const COPY = {
  en: {
    title: "Interactive Postgres Pool-Storm & MVCC Bloat Simulator",
    subtitle: "Simulate serverless connection storms, PgBouncer transaction pooling, and autovacuum lag.",
    tick: "Tick",
    play: "Play",
    pause: "Pause",
    step: "Step (+1s)",
    reset: "Reset",
    concurrency: "Serverless Workers",
    maxConn: "Postgres max_connections",
    poolSize: "PgBouncer Pool Size",
    writeQps: "Write QPS",
    pgbouncer: "PgBouncer Transaction Pool",
    autovacuum: "Autovacuum Active",
    on: "ON",
    off: "OFF",
    activeDb: "Active DB Connections",
    queued: "Queued Requests",
    rejected: "Rejected Conn/s",
    p99: "Effective P99",
    deadTuple: "Dead-Tuple Ratio",
    walBacklog: "WAL Backlog",
    presets: "Presets",
    hints: {
      healthy: "Connection pool, MVCC dead tuples, and WAL retention are healthy.",
      pool_queuing: "PgBouncer is absorbing bursts cleanly with bounded queue latency.",
      connection_storm: "FATAL: remaining connection slots are reserved. Enable PgBouncer transaction pooling.",
      wal_bloat_critical: "Critical MVCC bloat / WAL backlog. Re-enable autovacuum and drop inactive replication slots.",
    },
  },
  th: {
    title: "เครื่องจำลอง Postgres Pool Storm และ MVCC WAL Bloat",
    subtitle: "จำลองพายุ connection จาก Serverless, การใช้ PgBouncer และผลกระทบเมื่อปิด Autovacuum",
    tick: "เวลา",
    play: "เล่นอัตโนมัติ",
    pause: "หยุดชั่วคราว",
    step: "ก้าวถัดไป (+1s)",
    reset: "รีเซ็ต",
    concurrency: "จำนวน Serverless Workers",
    maxConn: "Postgres max_connections",
    poolSize: "ขนาด PgBouncer Pool",
    writeQps: "อัตราการเขียน (Write QPS)",
    pgbouncer: "PgBouncer Transaction Pool",
    autovacuum: "สถานะ Autovacuum",
    on: "เปิด",
    off: "ปิด",
    activeDb: "Active DB Connections",
    queued: "คำขอที่รอคิว",
    rejected: "ถูกปฏิเสธ (conn/s)",
    p99: "Effective P99",
    deadTuple: "สัดส่วน Dead Tuple",
    walBacklog: "WAL ค้างสะสม",
    presets: "สถานการณ์จำลอง",
    hints: {
      healthy: "จำนวน Connection, Dead Tuple และ WAL อยู่ในเกณฑ์ปกติ",
      pool_queuing: "PgBouncer กำลังช่วยจัดคิวโหลดหนักได้อย่างปลอดภัยโดยไม่ทำให้ DB ล่ม",
      connection_storm: "FATAL: remaining connection slots are reserved กรุณาเปิดใช้ PgBouncer Transaction Pooling",
      wal_bloat_critical: "วิกฤต MVCC Bloat / WAL เต็มดิสก์ กรุณาเปิด Autovacuum และลบ Inactive Replication Slot",
    },
  },
} as const;

const toneOf = (s: PgPoolStatus): "success" | "warning" | "danger" =>
  s === "healthy" ? "success" : s === "pool_queuing" ? "warning" : "danger";

export function PostgresPoolStormSimulator({ locale = "en" }: PostgresPoolStormSimulatorProps) {
  const t = COPY[locale];
  const baseId = useId();
  const [params, setParams] = useState<PgPoolSimParams>(PG_POOL_PRESETS[0].params);
  const [tick, setTick] = useState<PgPoolSimTickResult>(() => createInitialPgPoolTick());
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick((prev) => stepPgPoolSimulation(prev, params)), 650);
    return () => window.clearInterval(id);
  }, [running, params]);

  const applyPreset = (nextParams: PgPoolSimParams) => {
    setParams(nextParams);
    setTick((prev) => stepPgPoolSimulation(prev, nextParams));
  };

  const resetAll = () => {
    setRunning(false);
    setTick(createInitialPgPoolTick());
  };

  const tone = toneOf(tick.status);
  const badgeVariant: BadgeVariant = tone;
  const connPct = Math.min(100, Math.round((tick.activeDbConnections / Math.max(1, params.maxConnections)) * 100));
  const sliders = [
    { key: "serverlessConcurrency" as const, id: `${baseId}-conc`, label: t.concurrency, min: 0, max: 800, step: 10 },
    { key: "maxConnections" as const, id: `${baseId}-max`, label: t.maxConn, min: 20, max: 500, step: 10 },
    { key: "pgbouncerPoolSize" as const, id: `${baseId}-pool`, label: t.poolSize, min: 5, max: 100, step: 5 },
    { key: "writeQps" as const, id: `${baseId}-write`, label: t.writeQps, min: 0, max: 1000, step: 25 },
  ];

  return (
    <Card tone="panel" className="my-6 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 m-0">{t.title}</h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 mb-0">{t.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="neutral">{t.tick}: {tick.tickSec}s</Badge>
          <Badge variant={badgeVariant}>{tick.status}</Badge>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{t.presets}:</span>
        {PG_POOL_PRESETS.map((preset) => (
          <Button
            key={preset.id}
            variant={preset.id === "crisis" ? "danger" : "secondary"}
            size="xs"
            onClick={() => applyPreset(preset.params)}
          >
            {preset.name}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        {sliders.map((s) => (
          <div key={s.key} className="space-y-1">
            <label htmlFor={s.id} className="flex justify-between font-medium">
              <span>{s.label}</span>
              <span className="font-mono">{params[s.key]}</span>
            </label>
            <input
              id={s.id}
              type="range"
              min={s.min}
              max={s.max}
              step={s.step}
              value={params[s.key]}
              onChange={(e) => setParams((p) => ({ ...p, [s.key]: Number(e.target.value) }))}
              className="w-full accent-indigo-600"
            />
          </div>
        ))}
        <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2">
          <span className="font-medium">{t.pgbouncer}</span>
          <Button
            variant={params.pgbouncerEnabled ? "primary" : "outline"}
            size="xs"
            aria-pressed={params.pgbouncerEnabled}
            onClick={() => setParams((p) => ({ ...p, pgbouncerEnabled: !p.pgbouncerEnabled }))}
          >
            {params.pgbouncerEnabled ? t.on : t.off}
          </Button>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2">
          <span className="font-medium">{t.autovacuum}</span>
          <Button
            variant={params.autovacuumEnabled ? "primary" : "outline"}
            size="xs"
            aria-pressed={params.autovacuumEnabled}
            onClick={() => setParams((p) => ({ ...p, autovacuumEnabled: !p.autovacuumEnabled }))}
          >
            {params.autovacuumEnabled ? t.on : t.off}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" onClick={() => setRunning((r) => !r)}>
          {running ? t.pause : t.play}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setTick((prev) => stepPgPoolSimulation(prev, params))}>
          {t.step}
        </Button>
        <Button variant="outline" size="sm" onClick={resetAll}>{t.reset}</Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="space-y-1">
          <div className="flex justify-between font-mono">
            <span>{t.activeDb}</span>
            <span>{tick.activeDbConnections} / {params.maxConnections} ({connPct}%)</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={cn(
                "h-full transition-all duration-300 motion-reduce:transition-none",
                connPct >= 95 ? "bg-rose-600" : connPct >= 75 ? "bg-amber-500" : "bg-emerald-500",
              )}
              style={{ width: `${connPct}%` }}
            />
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between font-mono">
            <span>{t.deadTuple}</span>
            <span>{tick.deadTupleRatioPct}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={cn(
                "h-full transition-all duration-300 motion-reduce:transition-none",
                tick.deadTupleRatioPct >= 50 ? "bg-rose-600" : tick.deadTupleRatioPct >= 25 ? "bg-amber-500" : "bg-indigo-500",
              )}
              style={{ width: `${Math.min(100, tick.deadTupleRatioPct)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2">
          <div className="text-slate-500">{t.queued}</div>
          <div className="text-sm font-semibold">{tick.queuedRequests}</div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2">
          <div className="text-slate-500">{t.rejected}</div>
          <div className="text-sm font-semibold">{tick.rejectedConnectionsPerSec}</div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2">
          <div className="text-slate-500">{t.p99}</div>
          <div className="text-sm font-semibold">{tick.effectiveP99Ms} ms</div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2">
          <div className="text-slate-500">{t.walBacklog}</div>
          <div className="text-sm font-semibold">{tick.walBacklogMb} MB</div>
        </div>
      </div>

      <AlertBanner tone={tone}>{t.hints[tick.status]}</AlertBanner>
    </Card>
  );
}
