import { NextResponse } from "next/server";
import { connection } from "next/server";

export async function GET() {
  await connection();
  const liffId = (process.env.NEXT_PUBLIC_LIFF_ID || process.env.LIFF_ID || "").trim();
  return NextResponse.json({ liffId });
}
