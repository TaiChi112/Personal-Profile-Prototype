export type EpollErrorState =
  | "healthy"
  | "degraded"
  | "emfile_exhausted"
  | "ephemeral_port_exhausted";

export interface EpollSimParams {
  readonly incomingRps: number;
  readonly ulimitNofile: number;
  readonly ephemeralPortRange: number;
  readonly upstreamLatencyMs: number;
  readonly keepAliveEnabled: boolean;
  readonly timeWaitSec: number;
}

export interface EpollSimTickResult {
  readonly tickSec: number;
  readonly activeSockets: number;
  readonly timeWaitSockets: number;
  readonly openFileDescriptors: number;
  readonly fdUtilizationPct: number;
  readonly portUtilizationPct: number;
  readonly errorState: EpollErrorState;
  readonly droppedRequestsPerSec: number;
  readonly remediationHint: string;
}

export interface EpollSimPreset {
  readonly id: "normal" | "crisis" | "fixed";
  readonly name: string;
  readonly params: EpollSimParams;
}

const BASE_PROCESS_FDS = 16;
const KEEP_ALIVE_UPSTREAM_POOL_CAP = 32;

export const EPOLL_PRESETS: readonly EpollSimPreset[] = [
  {
    id: "normal",
    name: "Normal Traffic",
    params: {
      incomingRps: 80,
      ulimitNofile: 4096,
      ephemeralPortRange: 28232,
      upstreamLatencyMs: 60,
      keepAliveEnabled: true,
      timeWaitSec: 60,
    },
  },
  {
    id: "crisis",
    name: "Crisis: No Keep-Alive + ulimit 1024",
    params: {
      incomingRps: 650,
      ulimitNofile: 1024,
      ephemeralPortRange: 28232,
      upstreamLatencyMs: 400,
      keepAliveEnabled: false,
      timeWaitSec: 60,
    },
  },
  {
    id: "fixed",
    name: "Fixed: Keep-Alive + ulimit 65535",
    params: {
      incomingRps: 650,
      ulimitNofile: 65535,
      ephemeralPortRange: 28232,
      upstreamLatencyMs: 400,
      keepAliveEnabled: true,
      timeWaitSec: 60,
    },
  },
] as const;

const finiteOr = (v: number, fallback: number): number =>
  Number.isFinite(v) ? v : fallback;
const clamp = (v: number, min: number, max: number): number =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;
const round1 = (v: number): number => Math.round(v * 10) / 10;

export function sanitizeEpollParams(raw: EpollSimParams): EpollSimParams {
  return {
    incomingRps: clamp(finiteOr(raw.incomingRps, 0), 0, 100000),
    ulimitNofile: Math.round(clamp(finiteOr(raw.ulimitNofile, 1024), 16, 1048576)),
    ephemeralPortRange: Math.round(clamp(finiteOr(raw.ephemeralPortRange, 28232), 64, 65535)),
    upstreamLatencyMs: clamp(finiteOr(raw.upstreamLatencyMs, 0), 0, 30000),
    keepAliveEnabled: Boolean(raw.keepAliveEnabled),
    timeWaitSec: clamp(finiteOr(raw.timeWaitSec, 60), 0, 240),
  };
}

export function createInitialEpollTick(): EpollSimTickResult {
  return {
    tickSec: 0,
    activeSockets: 0,
    timeWaitSockets: 0,
    openFileDescriptors: 0,
    fdUtilizationPct: 0,
    portUtilizationPct: 0,
    errorState: "healthy",
    droppedRequestsPerSec: 0,
    remediationHint: "Ready to simulate. Step or play to inspect kernel tables.",
  };
}

export function stepEpollSimulation(
  prev: EpollSimTickResult,
  rawParams: EpollSimParams,
): EpollSimTickResult {
  const params = sanitizeEpollParams(rawParams);
  const tickSec = Math.max(0, Math.floor(finiteOr(prev.tickSec, 0))) + 1;
  const activeSockets = Math.ceil(params.incomingRps * (params.upstreamLatencyMs / 1000));
  const timeWaitSockets = params.keepAliveEnabled
    ? 0
    : Math.round(params.incomingRps * Math.min(tickSec, params.timeWaitSec));

  const outboundFds = params.keepAliveEnabled
    ? Math.min(activeSockets, KEEP_ALIVE_UPSTREAM_POOL_CAP)
    : activeSockets + Math.round(timeWaitSockets * 0.25);

  const openFileDescriptors = BASE_PROCESS_FDS + activeSockets + outboundFds;
  const fdUtilizationPct = round1(clamp((openFileDescriptors / params.ulimitNofile) * 100, 0, 100));
  const totalPortPressure = activeSockets + timeWaitSockets;
  const portUtilizationPct = round1(
    clamp((totalPortPressure / params.ephemeralPortRange) * 100, 0, 100),
  );

  let errorState: EpollErrorState = "healthy";
  let droppedRequestsPerSec = 0;
  let remediationHint = "Kernel FD table and ephemeral port pool are healthy.";

  if (openFileDescriptors >= params.ulimitNofile) {
    errorState = "emfile_exhausted";
    const ratio = clamp((openFileDescriptors - params.ulimitNofile + 1) / params.ulimitNofile, 0.25, 0.95);
    droppedRequestsPerSec = params.incomingRps > 0 ? Math.max(1, Math.round(params.incomingRps * ratio)) : 0;
    remediationHint = "EMFILE: Raise ulimit -n (LimitNOFILE=65536) and enable HTTP Keep-Alive pooling.";
  } else if (totalPortPressure >= params.ephemeralPortRange) {
    errorState = "ephemeral_port_exhausted";
    const ratio = clamp((totalPortPressure - params.ephemeralPortRange + 1) / params.ephemeralPortRange, 0.35, 0.95);
    droppedRequestsPerSec = params.incomingRps > 0 ? Math.max(1, Math.round(params.incomingRps * ratio)) : 0;
    remediationHint = "EADDRNOTAVAIL: Enable HTTP Keep-Alive pooling to eliminate 60s TIME_WAIT port churn.";
  } else if (fdUtilizationPct >= 75 || portUtilizationPct >= 75) {
    errorState = "degraded";
    droppedRequestsPerSec = Math.round(params.incomingRps * 0.05);
    remediationHint = "Warning: Utilization exceeded 75%. Enable Keep-Alive and monitor open_fds / max_fds.";
  }

  return {
    tickSec,
    activeSockets,
    timeWaitSockets,
    openFileDescriptors,
    fdUtilizationPct,
    portUtilizationPct,
    errorState,
    droppedRequestsPerSec,
    remediationHint,
  };
}
