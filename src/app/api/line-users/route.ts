import { NextRequest, NextResponse } from "next/server";
import { getLineUser, upsertLineUser } from "@/lib/sheets";
import { MEMBER_COOKIE_NAME } from "@/lib/current-member";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const lineUserId = searchParams.get("lineUserId");
  if (!lineUserId) {
    return NextResponse.json({ error: "lineUserId required" }, { status: 400 });
  }
  try {
    const user = await getLineUser(lineUserId);
    const memberName = user?.memberName ?? null;
    const currentCookie = req.cookies.get(MEMBER_COOKIE_NAME)?.value ?? null;
    const syncedCookie = Boolean(memberName && currentCookie !== memberName);

    const res = NextResponse.json({ memberName, syncedCookie });
    if (memberName && syncedCookie) {
      res.cookies.set(MEMBER_COOKIE_NAME, memberName, {
        path: "/",
        maxAge: COOKIE_MAX_AGE,
        sameSite: "lax",
      });
    }
    return res;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { lineUserId, memberName, displayName } = await req.json();
    if (!lineUserId || !memberName) {
      return NextResponse.json({ error: "Invalid data" }, { status: 400 });
    }
    await upsertLineUser(lineUserId, memberName, displayName ?? "");
    const res = NextResponse.json({ success: true });
    res.cookies.set(MEMBER_COOKIE_NAME, memberName, {
      path: "/",
      maxAge: COOKIE_MAX_AGE,
      sameSite: "lax",
    });
    return res;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
