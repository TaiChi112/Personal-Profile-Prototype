import { NextResponse } from "next/server";
import { z } from "zod";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

const LeadPayloadSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  company: z.string().trim().min(1, "Company is required").max(160),
  email: z.string().trim().email("Valid email is required").max(254).optional(),
});

export async function POST(req: Request) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON request body" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = LeadPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstMessage =
      parsed.error.issues[0]?.message ?? "Invalid lead payload";
    return NextResponse.json(
      { error: firstMessage },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  // Return explicit 501 instead of silently discarding lead submissions.
  return NextResponse.json(
    {
      error: "Lead capture persistence is currently disabled.",
      code: "LEADS_DISABLED",
    },
    { status: 501, headers: NO_STORE_HEADERS },
  );
}
