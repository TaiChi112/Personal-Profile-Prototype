import type { z } from "zod";

export interface PlatformProblemDetail {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  issues?: unknown[];
}

export type PlatformStorageHeaderMode =
  | "prisma_postgres"
  | "memory_fallback"
  | "prisma-opportunistic"
  | "memory";

export interface PlatformHeaderOptions {
  apiVersion?: string;
  versionHeaderName?: string;
  storageHeaderName?: string;
  storageMode?: PlatformStorageHeaderMode;
  idempotentReplay?: boolean;
  extra?: Record<string, string>;
}

/** Builds standard non-cached response headers carrying storage mode and API version metadata. */
export function buildPlatformHeaders(
  options: PlatformHeaderOptions = {},
): Record<string, string> {
  const versionHeader = options.versionHeaderName ?? "X-Platform-API-Version";
  const storageHeader = options.storageHeaderName ?? "X-Platform-Storage";
  const headers: Record<string, string> = {
    "Cache-Control": "no-store, max-age=0",
    [versionHeader]: options.apiVersion ?? "1.0",
    [storageHeader]: options.storageMode ?? "memory_fallback",
  };
  if (options.idempotentReplay) {
    headers["X-Idempotent-Replay"] = "true";
  }
  if (options.extra) {
    Object.assign(headers, options.extra);
  }
  return headers;
}

/** Returns an RFC 7807 `application/problem+json` response with no-store cache headers. */
export function buildProblemResponse(
  problem: PlatformProblemDetail,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(problem), {
    status: problem.status,
    headers: {
      "Content-Type": "application/problem+json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      ...headers,
    },
  });
}

export type JsonValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; response: Response };

/** Parses and validates a Request JSON body against a Zod schema, returning RFC 7807 on failure. */
export async function parseJsonWithSchema<T>(
  request: Request,
  schema: z.ZodType<T>,
  options: {
    instance: string;
    invalidJsonType?: string;
    invalidPayloadType?: string;
    invalidPayloadTitle?: string;
    headers?: Record<string, string>;
  },
): Promise<JsonValidationResult<T>> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return {
      ok: false,
      response: buildProblemResponse(
        {
          type:
            options.invalidJsonType ??
            "https://platform.local/errors/invalid-json",
          title: "Malformed JSON Payload",
          status: 400,
          detail: "Request body must be valid JSON.",
          instance: options.instance,
        },
        options.headers,
      ),
    };
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      response: buildProblemResponse(
        {
          type:
            options.invalidPayloadType ??
            "https://platform.local/errors/invalid-payload",
          title: options.invalidPayloadTitle ?? "Invalid Request Payload",
          status: 400,
          detail: parsed.error.issues.map((issue) => issue.message).join("; "),
          instance: options.instance,
          issues: parsed.error.issues,
        },
        options.headers,
      ),
    };
  }

  return { ok: true, data: parsed.data };
}
