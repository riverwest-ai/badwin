import { NextResponse } from "next/server";
import { addMatch, deleteMatch, getMatches, updateMatch } from "@/lib/sheets";

function validateMatchInput(body: {
  date?: unknown;
  team1?: unknown;
  team2?: unknown;
  score1?: unknown;
  score2?: unknown;
}):
  | {
      ok: true;
      data: {
        date: string;
        team1: string[];
        team2: string[];
        score1: number;
        score2: number;
      };
    }
  | { ok: false; error: string } {
  const date = typeof body.date === "string" ? body.date.trim() : "";
  const team1 = Array.isArray(body.team1) ? body.team1.filter((p): p is string => typeof p === "string" && p.length > 0) : [];
  const team2 = Array.isArray(body.team2) ? body.team2.filter((p): p is string => typeof p === "string" && p.length > 0) : [];

  if (!date || !team1[0]) {
    return { ok: false, error: "日付とプレイヤー1は必須です" };
  }
  const players = [...team1, ...team2];
  if (new Set(players).size !== players.length) {
    return { ok: false, error: "同じプレイヤーを重複して選択できません" };
  }
  if (body.score1 == null || body.score2 == null || body.score1 === "" || body.score2 === "") {
    return { ok: false, error: "スコアを入力してください" };
  }
  const s1 = Number(body.score1);
  const s2 = Number(body.score2);
  if (!Number.isInteger(s1) || !Number.isInteger(s2) || s1 < 0 || s2 < 0 || s1 > 99 || s2 > 99) {
    return { ok: false, error: "スコアは0〜99の整数で入力してください" };
  }
  if (s1 === s2) {
    return { ok: false, error: "同点のスコアは記録できません" };
  }

  return { ok: true, data: { date, team1, team2, score1: s1, score2: s2 } };
}

export async function GET() {
  try {
    const matches = await getMatches();
    return NextResponse.json(matches);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to fetch matches" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = validateMatchInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const match = await addMatch(parsed.data);
    return NextResponse.json(match, { status: 201 });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to add match" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    if (!body?.id || typeof body.id !== "string") {
      return NextResponse.json({ error: "Invalid match id" }, { status: 400 });
    }
    const parsed = validateMatchInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    await updateMatch({ id: body.id, ...parsed.data });
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to update match" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    await deleteMatch(id);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to delete match" }, { status: 500 });
  }
}
