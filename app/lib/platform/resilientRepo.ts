export type PlatformStorageMode = "prisma_postgres" | "memory_fallback";

export const DEFAULT_PLATFORM_DB_TIMEOUT_MS = 2500;

/** Returns true when strict PostgreSQL persistence is explicitly enforced via env. */
export function isStrictDbMode(): boolean {
  return process.env.STATEFLOW_STRICT_DB === "true";
}

/** Redacts embedded credentials from database URLs or driver error messages. */
export function redactDatabaseCredentials(raw: string): string {
  return raw
    .replace(/([a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^:\s/@]+):([^@\s/]+)@/g, "$1:***@")
    .replace(/(password\s*[=:]\s*)([^\s,;]+)/gi, "$1***");
}

/** Raised when STATEFLOW_STRICT_DB=true and PostgreSQL is unconfigured, timed out, or unreachable. */
export class StrictDatabaseUnavailableError extends Error {
  readonly status = 503;
  readonly label: string;

  constructor(label: string, reason: string) {
    super(
      `[strict-db] ${label} unavailable: ${redactDatabaseCredentials(reason)}`,
    );
    this.name = "StrictDatabaseUnavailableError";
    this.label = label;
  }
}

/** Races an async operation against a bounded timeout, cleaning up its timer cleanly. */
export async function withTimeoutGuard<T>(
  operation: Promise<T>,
  timeoutMs: number,
  label: string,
  scopePrefix = "platform-repo",
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              `[${scopePrefix}] ${label} timed out after ${timeoutMs}ms`,
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export interface DbFallbackResult<T> {
  value: T;
  storageMode: PlatformStorageMode;
  degraded: boolean;
  errorMessage?: string;
}

/** Executes primary DB call with bounded timeout and fails open to deterministic fallback storage unless strictMode is active. */
export async function withDbFallback<T>(options: {
  label: string;
  primary: () => Promise<T>;
  fallback: () => Promise<T> | T;
  timeoutMs?: number;
  hasDatabaseConnection?: () => boolean;
  strictMode?: boolean | (() => boolean);
  onFallback?: (mode: PlatformStorageMode, message?: string) => void;
}): Promise<DbFallbackResult<T>> {
  const isDbConfigured =
    options.hasDatabaseConnection ??
    (() => Boolean(process.env.DATABASE_URL?.trim()));
  const strict =
    typeof options.strictMode === "function"
      ? options.strictMode()
      : (options.strictMode ?? isStrictDbMode());

  if (!isDbConfigured()) {
    options.onFallback?.("memory_fallback");
    if (strict) {
      throw new StrictDatabaseUnavailableError(
        options.label,
        "DATABASE_URL is not configured while STATEFLOW_STRICT_DB=true.",
      );
    }
    return {
      value: await options.fallback(),
      storageMode: "memory_fallback",
      degraded: true,
    };
  }

  try {
    const value = await withTimeoutGuard(
      options.primary(),
      options.timeoutMs ?? DEFAULT_PLATFORM_DB_TIMEOUT_MS,
      options.label,
    );
    options.onFallback?.("prisma_postgres");
    return {
      value,
      storageMode: "prisma_postgres",
      degraded: false,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    options.onFallback?.("memory_fallback", message);
    if (strict) {
      throw new StrictDatabaseUnavailableError(options.label, message);
    }
    return {
      value: await options.fallback(),
      storageMode: "memory_fallback",
      degraded: true,
      errorMessage: message,
    };
  }
}
