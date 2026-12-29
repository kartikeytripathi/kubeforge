import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { LabAttempt } from "@/lib/models/LabAttempt";
import { rateLimit } from "@/lib/rateLimit";
import { VALID_LAB_IDS } from "@/lib/labs";
import { parseAttempt } from "@/lib/validate";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false }, { status: 401 });

  if (!(await rateLimit(`attempt:${session.user.id}`, 30, 60_000))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const body = parseAttempt(await req.json());
    if (!body || !VALID_LAB_IDS.has(body.labId)) {
      return NextResponse.json({ error: "invalid request" }, { status: 400 });
    }
    const { labId, yaml, passed } = body;

    await connectDB();
    await LabAttempt.create({
      userId: session.user.id,
      labId,
      yaml,
      passed,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
