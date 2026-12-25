"use client";

import type { ComponentType } from "react";
import dynamic from "next/dynamic";
import type { SandpackProps } from "@codesandbox/sandpack-react";

const Sandpack = dynamic<SandpackProps>(
  () =>
    import("@codesandbox/sandpack-react").then(
      (mod) => mod.Sandpack as ComponentType<SandpackProps>,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="my-6 h-80 w-full animate-pulse rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900" />
    ),
  },
);

interface PlaygroundProps extends Omit<SandpackProps, "template"> {
  /**
   * The template to use for the sandbox.
   * Commonly "react", "react-ts", "vanilla", "vanilla-ts", etc.
   * Default is "react".
   */
  template?: SandpackProps["template"];
}

export function Playground({ template = "react", ...props }: PlaygroundProps) {
  return (
    <div className="my-6 sandbox-container">
      <Sandpack
        template={template}
        theme="dark"
        options={{
          showNavigator: true,
          showTabs: true,
          closableTabs: true,
        }}
        {...props}
      />
    </div>
  );
}
