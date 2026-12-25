import { NextResponse } from "next/server";
import { z } from "zod";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

const NewsletterSubscribeSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(254),
});

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = NewsletterSubscribeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Valid email is required" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  // Explicitly fail closed until a persistent subscription backend is enabled;
  // never log raw subscriber email addresses to stdout.
  return NextResponse.json(
    {
      error: "Newsletter subscriptions are currently disabled.",
      code: "NEWSLETTER_DISABLED",
    },
    { status: 501, headers: NO_STORE_HEADERS },
  );
}
