"use client";

import { AlertTriangle } from "lucide-react";
import type React from "react";
import { AlertBanner, Button } from "@/app/components/primitives";

interface WasmFallbackAlertProps {
  message?: string;
  onRetry?: () => void;
}

export const WasmFallbackAlert: React.FC<WasmFallbackAlertProps> = ({
  message = "Failed to load WebAssembly module. The application is running in fallback mode with degraded performance.",
  onRetry,
}) => (
  <AlertBanner
    role="alert"
    tone="warning"
    className="wasm-fallback-alert my-4 p-4 items-start"
    icon={<AlertTriangle className="w-5 h-5 mt-0.5" />}
  >
    <h4 className="font-semibold text-sm mb-1">WebAssembly Load Warning</h4>
    <p className="text-xs opacity-90">{message}</p>
    {onRetry ? (
      <div className="mt-3">
        <Button type="button" variant="secondary" size="xs" onClick={onRetry}>
          Retry
        </Button>
      </div>
    ) : null}
  </AlertBanner>
);

export default WasmFallbackAlert;
