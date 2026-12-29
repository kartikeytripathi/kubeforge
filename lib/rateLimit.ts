import { model, models, Schema } from "mongoose";
import { connectDB } from "@/lib/mongoose";

// Fixed-window rate limiter stored in MongoDB, so the limit holds across all
// serverless instances (an in-memory Map is per-instance on Vercel).
// Documents expire automatically via a TTL index on `expiresAt`.

const schema = new Schema({
  _id:       { type: String }, // `${key}:${windowStart}`
  count:     { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const RateLimit = models.RateLimit ?? model("RateLimit", schema);

export async function rateLimit(
  key: string,
  limit = 20,
  windowMs = 60_000,
): Promise<boolean> {
  const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
  try {
    await connectDB();
    const doc = await RateLimit.findOneAndUpdate(
      { _id: `${key}:${windowStart}` },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart + windowMs * 2) } },
      { upsert: true, new: true, lean: true },
    );
    return (doc as { count: number }).count <= limit;
  } catch {
    // Fail open: a DB hiccup shouldn't block learners from saving progress.
    return true;
  }
}
