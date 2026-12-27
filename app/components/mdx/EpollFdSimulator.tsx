"use client";

import { useEffect, useId, useState } from "react";
import { AlertBanner, Badge, type BadgeVariant, Button, Card, cn } from "@/app/components/primitives";
import {
  EPOLL_PRESETS,
  type EpollErrorState,
  type EpollSimParams,
  type EpollSimTickResult,
  createInitialEpollTick,
  stepEpollSimulation,
} from "@/app/lib/simulators/epoll-fd-sim";

export interface EpollFdSimulatorProps {
  locale?: "en" | "th";
}

const COPY = {
  en: {
    title: "Interactive Epoll / EMFILE & Ephemeral Port Simulator",
    subtitle: "Adjust traffic, ulimit -n, and HTTP Keep-Alive to observe kernel exhaustion.",
    tick: "Tick",
    play: "Play",
    pause: "Pause",
    step: "Step (+1s)",
    reset: "Reset",
    rps: "Incoming RPS",
    ulimit: "ulimit -n (Max FDs)",
    latency: "Upstream Latency (ms)",
    keepAlive: "HTTP Keep-Alive Pool",
    enabled: "Enabled",
    disabled: "Disabled",
    fdUsage: "Open File Descriptors",
    portUsage: "Ephemeral Port Pressure",
    timeWait: "TIME_WAIT Sockets",
    dropped: "Dropped req/s",
    presets: "Presets",
  },
  th: {
    title: "เครื่องจำลอง Epoll / EMFILE และ Ephemeral Port",
    subtitle: "ปรับค่า RPS, ulimit -n และ HTTP Keep-Alive เพื่อดูการเต็มของตาราง Kernel",
    tick: "เวลา",
    play: "เล่นอัตโนมัติ",
    pause: "หยุดชั่วคราว",
    step: "ก้าวถัดไป (+1s)",
    reset: "รีเซ็ต",
    rps: "ทราฟฟิกขาเข้า (RPS)",
    ulimit: "ulimit -n (เพดาน FD)",
    latency: "Upstream Latency (ms)",
    keepAlive: "HTTP Keep-Alive Pool",
    enabled: "เปิดใช้งาน",
    disabled: "ปิดใช้งาน",
    fdUsage: "จำนวน File Descriptor ที่เปิดอยู่",
    portUsage: "การใช้ Ephemeral Port",
    timeWait: "Socket ในสถานะ TIME_WAIT",
    dropped: "คำขอที่ถูกตัด (req/s)",
    presets: "สถานการณ์จำลอง",
  },
} as const;

const toneOf = (s: EpollErrorState): "success" | "warning" | "danger" =>
  s === "healthy" ? "success" : s === "degraded" ? "warning" : "danger";

export function EpollFdSimulator({ locale = "en" }: EpollFdSimulatorProps) {
  const t = COPY[locale];
  const baseId = useId();
  const [params, setParams] = useState<EpollSimParams>(EPOLL_PRESETS[0].params);
  const [tick, setTick] = useState<EpollSimTickResult>(() => createInitialEpollTick());
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTick((prev) => stepEpollSimulation(prev, params)), 650);
    return () => window.clearInterval(id);
  }, [running, params]);

  const applyPreset = (nextParams: EpollSimParams) => {
    setParams(nextParams);
    setTick((prev) => stepEpollSimulation(prev, nextParams));
  };

  const resetAll = () => {
    setRunning(false);
    setTick(createInitialEpollTick());
  };

  const tone = toneOf(tick.errorState);
  const badgeVariant: BadgeVariant = tone;
  const sliders = [
    { key: "incomingRps" as const, id: `${baseId}-rps`, label: t.rps, min: 0, max: 1500, step: 10, suffix: "" },
    { key: "ulimitNofile" as const, id: `${baseId}-ulimit`, label: t.ulimit, min: 256, max: 65535, step: 256, suffix: "" },
    { key: "upstreamLatencyMs" as const, id: `${baseId}-lat`, label: t.latency, min: 10, max: 1000, step: 10, suffix: " ms" },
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
          <Badge variant={badgeVariant}>{tick.errorState}</Badge>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{t.presets}:</span>
        {EPOLL_PRESETS.map((preset) => (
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
              <span className="font-mono">{params[s.key]}{s.suffix}</span>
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
          <span className="font-medium">{t.keepAlive}</span>
          <Button
            variant={params.keepAliveEnabled ? "primary" : "outline"}
            size="xs"
            aria-pressed={params.keepAliveEnabled}
            onClick={() => setParams((p) => ({ ...p, keepAliveEnabled: !p.keepAliveEnabled }))}
          >
            {params.keepAliveEnabled ? t.enabled : t.disabled}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" onClick={() => setRunning((r) => !r)}>
          {running ? t.pause : t.play}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setTick((prev) => stepEpollSimulation(prev, params))}>
          {t.step}
        </Button>
        <Button variant="outline" size="sm" onClick={resetAll}>{t.reset}</Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="space-y-1">
          <div className="flex justify-between font-mono">
            <span>{t.fdUsage}</span>
            <span>{tick.openFileDescriptors} / {params.ulimitNofile} ({tick.fdUtilizationPct}%)</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={cn(
                "h-full transition-all duration-300 motion-reduce:transition-none",
                tick.fdUtilizationPct >= 95 ? "bg-rose-600" : tick.fdUtilizationPct >= 75 ? "bg-amber-500" : "bg-emerald-500",
              )}
              style={{ width: `${Math.min(100, tick.fdUtilizationPct)}%` }}
            />
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between font-mono">
            <span>{t.portUsage}</span>
            <span>{tick.activeSockets + tick.timeWaitSockets} / {params.ephemeralPortRange} ({tick.portUtilizationPct}%)</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={cn(
                "h-full transition-all duration-300 motion-reduce:transition-none",
                tick.portUtilizationPct >= 95 ? "bg-rose-600" : tick.portUtilizationPct >= 75 ? "bg-amber-500" : "bg-indigo-500",
              )}
              style={{ width: `${Math.min(100, tick.portUtilizationPct)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2.5">
          <div className="text-slate-500">{t.timeWait}</div>
          <div className="text-sm font-semibold">{tick.timeWaitSockets}</div>
        </div>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2.5">
          <div className="text-slate-500">{t.dropped}</div>
          <div className="text-sm font-semibold">{tick.droppedRequestsPerSec}</div>
        </div>
      </div>

      <AlertBanner tone={tone}>{tick.remediationHint}</AlertBanner>
    </Card>
  );
}
