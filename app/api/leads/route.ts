import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: unknown;
      company?: unknown;
      email?: unknown;
    };
    const { name, company, email } = body;

    if (!name || typeof name !== 'string' || name.trim() === '') {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }
    if (!company || typeof company !== 'string' || company.trim() === '') {
      return NextResponse.json({ error: 'Company is required' }, { status: 400 });
    }

    const sanitizedEmail =
      email && typeof email === 'string' ? email.trim() : null;
    void sanitizedEmail;

    return NextResponse.json(
      { success: true, leadId: `lead-${Date.now()}` },
      { status: 201 },
    );
  } catch (error) {
    console.error('Failed to save lead:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
