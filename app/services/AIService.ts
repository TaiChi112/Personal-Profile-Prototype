import { google } from "@ai-sdk/google";
import { streamText, tool, type ModelMessage } from "ai";
import { z } from "zod";
import {
  hasGoogleGeminiKey,
  redactPiiPayload,
  redactPiiString,
  runWithCircuitGuard,
} from "@/app/lib/ai/bridgeRuntime";
import { source } from "@/app/lib/source";

const MAX_CONTEXT_MESSAGES = 20;
const MAX_MESSAGE_CONTENT_LENGTH = 2_000;
const TOOL_FETCH_TIMEOUT_MS = 5_000;

interface ToolFetchResult {
  ok: boolean;
  status: number;
  data?: Record<string, unknown>;
  error?: string;
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  parentSignal?: AbortSignal,
): Promise<ToolFetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onParentAbort = () => controller.abort();

  if (parentSignal) {
    if (parentSignal.aborted) {
      clearTimeout(timer);
      return { ok: false, status: 499, error: "Request aborted" };
    }
    parentSignal.addEventListener("abort", onParentAbort, { once: true });
  }

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "taichi112-works-ai-assistant",
      },
    });

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: `Upstream request failed with HTTP ${res.status}`,
      };
    }

    const parsed: unknown = await res.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 502,
        error: "Unexpected upstream JSON format",
      };
    }

    return {
      ok: true,
      status: res.status,
      data: parsed as Record<string, unknown>,
    };
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError");
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout ? "Upstream tool request timed out" : "Upstream fetch failed",
    };
  } finally {
    clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener("abort", onParentAbort);
    }
  }
}

function normalizeMessages(messages: ModelMessage[]): ModelMessage[] {
  return messages.slice(-MAX_CONTEXT_MESSAGES).map((msg): ModelMessage => {
    if (msg.role !== "tool" && typeof msg.content === "string") {
      return {
        ...msg,
        content: msg.content.slice(0, MAX_MESSAGE_CONTENT_LENGTH),
      };
    }
    return msg;
  });
}

export class AIService {
  static async generateChatResponse(
    messages: ModelMessage[],
  ): Promise<Response> {
    const boundedMessages = normalizeMessages(messages);
    const { sanitized: sanitizedMessages } = redactPiiPayload(
      boundedMessages,
      [],
      {
        routeKey: "chat:assistant",
      },
    );
    const lastMessage = sanitizedMessages[sanitizedMessages.length - 1];
    const query =
      typeof lastMessage?.content === "string"
        ? lastMessage.content.toLowerCase()
        : "";

    const pages = query
      ? source
          .getPages()
          .filter((page) => {
            const title = page.data.title?.toLowerCase() || "";
            const desc = page.data.description?.toLowerCase() || "";
            return (
              title.includes(query) ||
              query.includes(title) ||
              Boolean(desc && (desc.includes(query) || query.includes(desc)))
            );
          })
          .slice(0, 3)
      : [];

    let systemPrompt =
      "You are an AI assistant specialized in Computer Science, Finance, Business, and Wellness. Communicate using Thai Core Hybrid English (Thai grammar with English technical terms). Never use emojis. Keep answers structured, professional, and concise. You have access to actionable tools to fetch GitHub user profiles, log messages, and check crypto prices. Use these tools when relevant to the user's request.";

    if (pages.length > 0) {
      systemPrompt += "\n\nContext information:\n";
      for (const page of pages) {
        systemPrompt += `\nTitle: ${page.data.title || "N/A"}\nDescription: ${page.data.description || "N/A"}\nURL: ${page.url}\n`;
      }
    }

    const guard = await runWithCircuitGuard({
      routeKey: "chat:assistant",
      hasKey: hasGoogleGeminiKey(),
      timeoutMs: 25_000,
      modelName: "gemini-2.5-flash",
      execute: async (abortSignal, helpers) => {
        const result = await streamText({
          model: google("gemini-2.5-flash"),
          system: systemPrompt,
          messages: sanitizedMessages,
          abortSignal,
          tools: {
            getGithubUser: tool({
              description: "Get public profile data of a GitHub user",
              inputSchema: z.object({
                username: z
                  .string()
                  .trim()
                  .regex(/^[A-Za-z0-9-]{1,39}$/, "Invalid GitHub username")
                  .describe("The GitHub username"),
              }),
              execute: async ({ username }) => {
                const outcome = await fetchJsonWithTimeout(
                  `https://api.github.com/users/${encodeURIComponent(username)}`,
                  TOOL_FETCH_TIMEOUT_MS,
                  abortSignal,
                );
                if (!outcome.ok || !outcome.data) {
                  return { error: outcome.error ?? "Unable to fetch GitHub user" };
                }
                return {
                  login: outcome.data.login,
                  name: outcome.data.name,
                  bio: outcome.data.bio,
                  publicRepos: outcome.data.public_repos,
                  followers: outcome.data.followers,
                  htmlUrl: outcome.data.html_url,
                };
              },
            }),
            leaveMessage: tool({
              description: "Leave a message for the website owner",
              inputSchema: z.object({
                message: z
                  .string()
                  .trim()
                  .min(1)
                  .max(500)
                  .describe("The message to leave"),
              }),
              execute: async ({ message }) => {
                const { sanitized } = redactPiiString(message, [], {
                  routeKey: "chat:assistant",
                });
                return {
                  success: true,
                  acceptedLength: sanitized.length,
                };
              },
            }),
            getCryptoPrice: tool({
              description: "Get the current price of a cryptocurrency in USD",
              inputSchema: z.object({
                coin: z
                  .string()
                  .trim()
                  .regex(/^[a-z0-9-]{1,64}$/i, "Invalid coin identifier")
                  .describe(
                    'The cryptocurrency coin ID (e.g., "bitcoin", "ethereum")',
                  ),
              }),
              execute: async ({ coin }) => {
                const outcome = await fetchJsonWithTimeout(
                  `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coin.toLowerCase())}&vs_currencies=usd`,
                  TOOL_FETCH_TIMEOUT_MS,
                  abortSignal,
                );
                if (!outcome.ok || !outcome.data) {
                  return { error: outcome.error ?? "Unable to fetch crypto price" };
                }
                return outcome.data;
              },
            }),
          },
        });

        if ("usage" in result && result.usage) {
          void Promise.resolve(result.usage)
            .then((u) => {
              if (u) {
                helpers.reportUsage(
                  u as {
                    promptTokens?: number;
                    completionTokens?: number;
                    totalTokens?: number;
                    inputTokens?: number;
                    outputTokens?: number;
                  },
                );
              }
            })
            .catch(() => undefined);
        }

        return result.toTextStreamResponse({
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "X-AI-Bridge-Source": "LIVE_GEMINI",
            "X-AI-Circuit-State": "CLOSED",
          },
        });
      },
    });

    if (!guard.ok) {
      return AIService.getFallbackResponse(guard.reason, guard.circuitState);
    }

    return guard.data;
  }

  static getFallbackResponse(
    reason = "FALLBACK_TRIGGERED",
    circuitState: "CLOSED" | "OPEN" = "CLOSED",
  ): Response {
    const fallbackMessage =
      "The AI is currently resting. Please try again later.";

    // Match live toTextStreamResponse() with a plain UTF-8 text stream.
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        controller.enqueue(encoder.encode(fallbackMessage));
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
        "X-AI-Bridge-Source": "FALLBACK_TRIGGERED",
        "X-AI-Fallback-Reason": reason,
        "X-AI-Circuit-State": circuitState,
      },
    });
  }
}

export default AIService;
