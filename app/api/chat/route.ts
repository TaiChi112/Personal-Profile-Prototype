import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AIService } from "@/app/services/AIService";
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

const CHAT_RATE_LIMIT = 20;
const CHAT_RATE_WINDOW_MS = 60_000;
const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 2_000;
const MAX_TOTAL_CHARS = 12_000;

const ChatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z
    .string()
    .trim()
    .min(1, "Message content cannot be empty")
    .max(
      MAX_MESSAGE_CHARS,
      `Message content cannot exceed ${MAX_MESSAGE_CHARS} characters`,
    ),
});

const ChatRequestSchema = z
  .object({
    messages: z
      .array(ChatMessageSchema)
      .min(1, "At least one message is required")
      .max(MAX_MESSAGES, `Maximum ${MAX_MESSAGES} messages allowed per request`),
  })
  .refine(
    (data) =>
      data.messages.reduce((sum, message) => sum + message.content.length, 0) <=
      MAX_TOTAL_CHARS,
    {
      message: `Combined message length cannot exceed ${MAX_TOTAL_CHARS} characters`,
    },
  );

export async function POST(req: NextRequest) {
  const clientIp = extractClientIp(req.headers);
  const rate = consumeRateLimit({
    key: `chat:${clientIp}`,
    limit: CHAT_RATE_LIMIT,
    windowMs: CHAT_RATE_WINDOW_MS,
  });
  const rateHeaders = buildRateLimitHeaders(rate);

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many chat requests. Please retry shortly." },
      { status: 429, headers: rateHeaders },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body." },
      { status: 400, headers: rateHeaders },
    );
  }

  const parsed = ChatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid chat request payload.",
        issues: parsed.error.issues.map((issue) => issue.message),
      },
      { status: 400, headers: rateHeaders },
    );
  }

  const response = await AIService.generateChatResponse(parsed.data.messages);
  const mergedHeaders = new Headers(response.headers);
  for (const [key, value] of Object.entries(rateHeaders)) {
    mergedHeaders.set(key, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: mergedHeaders,
  });
}
