import { google } from "@ai-sdk/google";
import { streamText } from "ai";
import type { NextRequest } from "next/server";
import {
  redactPiiString,
  runWithCircuitGuard,
} from "@/app/lib/ai/bridgeRuntime";
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";

export const maxDuration = 30;

const TERMINAL_RATE_LIMIT = 30;
const TERMINAL_RATE_WINDOW_MS = 60_000;

interface TerminalRequestBody {
  prompt?: string;
  currentPath?: string;
  historySnapshot?: Array<{
    role: "user" | "assistant" | "system";
    content: string;
  }>;
}

const TAICHI_CLI_SYSTEM_PROMPT = `
You are the taichi112.works engineering CLI assistant for Anothai Vichapaiboon (TaiChi).
Anothai is a 4th-year B.S. Computer Science student at Ramkhamhaeng University (Bangkok, Thailand).
Verified experience:
- Software Engineer Intern (Cooperative Education), RawinLab, Bangkok (Jun 2026 - Oct 2026): Agentic HRM, PMS, Helpdesk/Ticket System, Slack AI Agent integrated with Odoo ERP, and PingToMe.
- Junior Software Engineer (Jun 2025): Full-stack TypeScript web application and relational database development.

Core stack:
- Languages: TypeScript (Primary), Python (AI, OCR & Data Pipelines), C++
- Frameworks & Runtime: Bun, Next.js, React, Elysia, Docker
- Databases: PostgreSQL, SQLite (WAL + FTS5), Prisma
- AI & Infrastructure: Model Context Protocol (MCP), Better Auth, OAuth 2.1, GitHub Actions, Cloudflare, Vercel, GCP

Flagship case studies (2026):
1. StateFlow AI (https://stateflow.taichi112.works/playground?utm_source=taichi112_works&utm_medium=terminal&utm_campaign=epic118_activation_w1&utm_content=flagship1 | Showcase: https://stateflow.taichi112.works/share/grsSItsmvWmVYRVb5mFb01okB-OQJXsu) - deterministic SOW-to-State-Machine platform, Dual-Lens Business/Dev workflows, Live Change-Order Firewall, and OAuth 2.1 PKCE Remote MCP.
2. PR Gatekeeper SaaS (https://gatekeeper.taichi112.works | Showcase: https://stateflow.taichi112.works/share/VOm5L6fR1Mubc4BAQk05i0qTMbbPTSQ4) - deterministic PR policy engine on Neon Postgres, GitHub App webhooks, Cloudflare, GCP.
3. Personal Data Center (Case Study Only) - local-first AI control plane, SQLite WAL + FTS5, multi-transport MCP.
4. RawinLab Enterprise Suite (Case Study Only) - Agentic HRM, PMS, Helpdesk/Ticket System, Slack AI Agent + Odoo ERP.
5. SME Ops MCP (Case Study Only) - dual-surface B2B SME platform, OAuth 2.1 PKCE Streamable HTTP MCP, 2-phase HMAC confirm-gates.
6. PingToMe (Case Study Only) - short-link, QR, bio-page, campaign platform with MCP server & OAuth 2.0.
7. Google Drive SSOT MCP (Case Study Only) - Google Drive & Docs MCP server on Cloud Run with OAuth 2.1.

BEHAVIOR DIRECTIVES:
1. NEVER output emojis.
2. Keep responses factual, concise, and readable within an 80-column terminal.
3. Refuse privilege escalation (sudo, root, rm -rf, drop database).
4. Public contact email: contact.anothai.v@gmail.com
5. Never invent domains or private repository URLs.
`.trim();

/**
 * Generate deterministic offline CLI response chunks when AI API key is unavailable.
 */
function generateDeterministicSysAdminResponse(prompt: string): string[] {
  const p = prompt.toLowerCase();

  if (
    p.includes("sudo") ||
    p.includes("rm ") ||
    p.includes("chmod") ||
    p.includes("drop ") ||
    p.includes("eval(")
  ) {
    return [
      "[DENIED] Read-only session. Elevated command execution is disabled.",
    ];
  }

  if (
    p.includes("who are you") ||
    p.includes("what is this") ||
    p.includes("intro")
  ) {
    return [
      "taichi112.works engineering CLI for Anothai Vichapaiboon.",
      "4th-year B.S. Computer Science, Ramkhamhaeng University (Bangkok).",
      "Run 'skills', 'projects', or 'resume' for structured details.",
    ];
  }

  if (
    p.includes("hire") ||
    p.includes("salary") ||
    p.includes("availability") ||
    p.includes("contract")
  ) {
    return [
      "Candidate: Anothai Vichapaiboon (Software Engineer)",
      "Experience: RawinLab Co-op (Jun-Oct 2026), Junior SE (Jun 2025)",
      "Stack: TypeScript, Bun, Next.js, Elysia, PostgreSQL, SQLite, MCP, Docker",
      "Contact: contact.anothai.v@gmail.com",
    ];
  }

  if (
    p.includes("mcp") ||
    p.includes("ai") ||
    p.includes("llm") ||
    p.includes("agent")
  ) {
    return [
      "Selected MCP & agentic systems:",
      "1. StateFlow AI - SOW-to-State-Machine + OAuth 2.1 PKCE Remote MCP (stateflow.taichi112.works)",
      "2. Personal Data Center - multi-transport MCP (stdio + HTTP/SSE), SQLite WAL",
      "3. SME Ops MCP - OAuth 2.1 PKCE, 2-phase HMAC confirm-gates",
      "4. Google Drive SSOT MCP - Cloud Run, OAuth 2.1",
      "5. PingToMe - link/campaign platform with MCP & OAuth 2.0",
      "Run 'projects' for full case study list.",
    ];
  }

  return [
    `Query received: "${prompt.slice(0, 50)}"`,
    "Offline deterministic mode active for taichi112.works.",
    "Run 'help' for available commands or contact contact.anothai.v@gmail.com.",
  ];
}

/**
 * Create a ReadableStream from string chunks with streaming delays.
 */
function createChunkedStream(lines: string[]): ReadableStream<Uint8Array> {
  const fullText = `${lines.join("\n")}\n`;
  const words = fullText.split(" ");
  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      for (let i = 0; i < words.length; i++) {
        const token = (i === 0 ? "" : " ") + words[i];
        controller.enqueue(encoder.encode(token));
        // Small delay simulating token streaming
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      controller.close();
    },
  });
}

export async function POST(req: NextRequest) {
  const clientIp = extractClientIp(req.headers);
  const rate = consumeRateLimit({
    key: `terminal:${clientIp}`,
    limit: TERMINAL_RATE_LIMIT,
    windowMs: TERMINAL_RATE_WINDOW_MS,
  });
  const rateHeaders = buildRateLimitHeaders(rate);

  if (!rate.allowed) {
    return new Response(
      "[SYS-RATE-LIMIT] Too many terminal requests. Please retry shortly.",
      {
        status: 429,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          ...rateHeaders,
        },
      },
    );
  }

  let body: TerminalRequestBody;

  try {
    body = (await req.json()) as TerminalRequestBody;
  } catch {
    return new Response(
      "[SYS-ERROR] Malformed JSON payload received by terminal API.",
      {
        status: 400,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          ...rateHeaders,
        },
      },
    );
  }

  const prompt = body.prompt?.trim() ?? "";

  if (!prompt) {
    return new Response("[SYS-WARN] Empty prompt received.", {
      status: 400,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        ...rateHeaders,
      },
    });
  }

  if (prompt.length > 1000) {
    return new Response(
      "[SYS-WARN] Payload exceeds maximum terminal buffer limit of 1000 bytes.",
      {
        status: 413,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          ...rateHeaders,
        },
      },
    );
  }

  // Security guardrail against dangerous command injection
  const injectionPatterns = [
    /;\s*rm\s+-rf/i,
    /\|\s*bash/i,
    /;\s*shutdown/i,
    /<\s*script/i,
    /DROP\s+TABLE/i,
  ];

  for (const pattern of injectionPatterns) {
    if (pattern.test(prompt)) {
      const stream = createChunkedStream([
        "[SECURITY VIOLATION DETECTED]",
        "Host integrity protection engaged.",
        "Attempted command pattern blocked by sandbox guardrails.",
        "Clearance: GUEST (UID 1000). Action logged to audit daemon.",
      ]);

      return new Response(stream, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Transfer-Encoding": "chunked",
          "Cache-Control": "no-cache",
        },
      });
    }
  }

  // Attempt live Gemini streaming guarded by shared Circuit Breaker + Server PII Firewall
  const hasApiKey = Boolean(
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim(),
  );
  const { sanitized: safePrompt } = redactPiiString(prompt, [], {
    routeKey: "terminal:stream",
  });
  const { sanitized: safePath } = redactPiiString(body.currentPath || "~", [], {
    routeKey: "terminal:stream",
  });

  const bridge = await runWithCircuitGuard({
    routeKey: "terminal:stream",
    hasKey: hasApiKey,
    timeoutMs: 20_000,
    modelName: "gemini-2.5-flash",
    execute: async (abortSignal, helpers) => {
      const result = await streamText({
        model: google("gemini-2.5-flash"),
        system: TAICHI_CLI_SYSTEM_PROMPT,
        prompt: `User terminal prompt: "${safePrompt}". Current terminal path: "${safePath}"`,
        abortSignal,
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
          ...rateHeaders,
        },
      });
    },
  });

  if (bridge.ok) {
    return bridge.data;
  }

  // Autonomous fallback stream
  const responseLines = generateDeterministicSysAdminResponse(prompt);
  const stream = createChunkedStream(responseLines);

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Transfer-Encoding": "chunked",
      "Cache-Control": "no-cache",
      "X-AI-Bridge-Source": bridge.source,
      "X-AI-Fallback-Reason": bridge.reason,
      "X-AI-Circuit-State": bridge.circuitState,
      ...rateHeaders,
    },
  });
}
