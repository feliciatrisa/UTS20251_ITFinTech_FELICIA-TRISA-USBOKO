// lib/otp-store.ts
import crypto from "crypto";
import mongoose, { Schema, model, models, Types, Document } from "mongoose";
import { dbConnect } from "./mongodb";

/**
 * OTP disimpan ter-hash + TTL + attempt limit.
 * TTL index akan otomatis menghapus data setelah kadaluarsa.
 */

export interface IOtpToken extends Document {
  userId: Types.ObjectId;
  hash: string;
  expiresAt: Date;
  attempts: number;
  maxAttempts: number;
  createdAt: Date;
  updatedAt: Date;
}

const OtpTokenSchema = new Schema<IOtpToken>(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true, ref: "User" },
    hash: { type: String, required: true },
    // HAPUS index:true di sini untuk hindari duplicate index warning
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
  },
  { timestamps: true }
);

// TTL index (satu-satunya index untuk expiresAt)
OtpTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpToken =
  (models.OtpToken as mongoose.Model<IOtpToken>) || model<IOtpToken>("OtpToken", OtpTokenSchema);

export function createOTP(length = 6): string {
  const base = "0123456789";
  let out = "";
  for (let i = 0; i < length; i++) out += base[Math.floor(Math.random() * base.length)];
  if (/^0+$/.test(out)) return "1" + out.slice(1);
  return out;
}

function getOtpSecret(): string {
  const secret = process.env.OTP_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error("Missing OTP_SECRET / JWT_SECRET for OTP hashing");
  return secret;
}

export function hashOTPForUser(userId: string, otp: string): string {
  const secret = getOtpSecret();
  const h = crypto.createHmac("sha256", secret);
  h.update(`${userId}:${otp}`);
  return h.digest("hex");
}

// (opsional) alias kompatibilitas
export function hashOTP(otp: string, userId: string) {
  return hashOTPForUser(userId, otp);
}

export async function storeOTPForUser(
  userId: string,
  hash: string,
  ttlSeconds = 5 * 60,
  maxAttempts = 5
): Promise<void> {
  await dbConnect();
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  await OtpToken.findOneAndUpdate(
    { userId },
    { $set: { hash, expiresAt, attempts: 0, maxAttempts } },
    { upsert: true, new: true }
  );
}

export async function verifyAndConsumeOTP(userId: string, otp: string): Promise<boolean> {
  await dbConnect();
  const doc = await OtpToken.findOne({ userId });
  if (!doc) return false;

  if (doc.expiresAt.getTime() < Date.now()) {
    await OtpToken.deleteOne({ _id: doc._id });
    return false;
  }
  if (doc.attempts >= doc.maxAttempts) {
    await OtpToken.deleteOne({ _id: doc._id });
    return false;
  }

  const expected = hashOTPForUser(userId, otp);
  const same = safeTimingCompare(Buffer.from(expected), Buffer.from(doc.hash));
  if (same) {
    await OtpToken.deleteOne({ _id: doc._id });
    return true;
  }

  await OtpToken.updateOne({ _id: doc._id }, { $inc: { attempts: 1 } });
  return false;
}

function safeTimingCompare(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
