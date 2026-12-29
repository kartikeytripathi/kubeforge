import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { LabCompletion } from "@/lib/models/LabCompletion";
import { rateLimit } from "@/lib/rateLimit";
import { VALID_LAB_IDS } from "@/lib/labs";
import { parseCompletion } from "@/lib/validate";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false }, { status: 401 });

  if (!(await rateLimit(`complete:${session.user.id}`, 10, 60_000))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const body = parseCompletion(await req.json());
    if (!body || !VALID_LAB_IDS.has(body.labId)) {
      return NextResponse.json({ error: "invalid request" }, { status: 400 });
    }
    const { labId, durationMs } = body;

    await connectDB();
    await LabCompletion.findOneAndUpdate(
      { userId: session.user.id, labId },
      { completedAt: new Date(), durationMs },
      { upsert: true }
    );

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
