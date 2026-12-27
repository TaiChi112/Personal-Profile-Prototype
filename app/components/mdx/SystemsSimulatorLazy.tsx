"use client";

import dynamic from "next/dynamic";
import type { EpollFdSimulatorProps } from "./EpollFdSimulator";
import type { PostgresPoolStormSimulatorProps } from "./PostgresPoolStormSimulator";

function SimulatorSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading interactive systems simulator"
      className="my-6 h-72 w-full animate-pulse motion-reduce:animate-none rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
    />
  );
}

export const EpollFdSimulator = dynamic<EpollFdSimulatorProps>(
  () => import("./EpollFdSimulator").then((mod) => mod.EpollFdSimulator),
  {
    ssr: false,
    loading: () => <SimulatorSkeleton />,
  },
);

export const PostgresPoolStormSimulator =
  dynamic<PostgresPoolStormSimulatorProps>(
    () =>
      import("./PostgresPoolStormSimulator").then(
        (mod) => mod.PostgresPoolStormSimulator,
      ),
    {
      ssr: false,
      loading: () => <SimulatorSkeleton />,
    },
  );
