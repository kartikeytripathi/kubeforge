import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { QuizAttempt } from "@/lib/models/QuizAttempt";
import { rateLimit } from "@/lib/rateLimit";
import { parseQuizAttempt } from "@/lib/validate";

const VALID_TIERS = new Set(["beginner", "intermediate", "advanced"]);

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false }, { status: 401 });

  if (!(await rateLimit(`quiz:${session.user.id}`, 10, 60_000))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const body = parseQuizAttempt(await req.json());
    if (!body || !VALID_TIERS.has(body.tier)) {
      return NextResponse.json({ error: "invalid request" }, { status: 400 });
    }
    const { tier, score, total, answers } = body;

    await connectDB();
    await QuizAttempt.create({
      userId: session.user.id,
      tier,
      score,
      total,
      answers,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
