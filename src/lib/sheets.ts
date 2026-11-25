import { auth, sheets, type sheets_v4 } from "googleapis/build/src/apis/sheets";
import { connection } from "next/server";
import { Match, Member } from "./types";

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

function getSpreadsheetId(): string {
  const id = process.env.GOOGLE_SPREADSHEET_ID?.trim();
  if (!id) throw new Error("GOOGLE_SPREADSHEET_ID is not set");
  return id;
}

// Cloud Run の複数インスタンス間でも古いデータが長時間残らないよう短命(15秒)にしつつ、
// タブ切り替えや連続遷移での Sheets API 往復をゼロにするインメモリキャッシュ
const CACHE_TTL_MS = 15_000;

type CacheSlot<T> = {
  data?: T;
  expiresAt: number;
  inflight?: Promise<T>;
};

let cachedSheetsClient: sheets_v4.Sheets | null = null;
let cachedSheetIds: Record<string, number> | null = null;

const membersSlot: CacheSlot<Member[]> = { expiresAt: 0 };
const matchesSlot: CacheSlot<Match[]> = { expiresAt: 0 };
const sessionsSlot: CacheSlot<Record<string, string>> = { expiresAt: 0 };
const lineUsersSlot: CacheSlot<Record<string, string>> = { expiresAt: 0 };

function getSheets(): sheets_v4.Sheets {
  if (!cachedSheetsClient) {
    const rawKey = process.env.GOOGLE_SERVICE_ACCOUNT_KEY?.trim();
    const googleAuth = rawKey
      ? new auth.GoogleAuth({
          credentials: JSON.parse(rawKey),
          scopes: SCOPES,
        })
      : new auth.GoogleAuth({
          scopes: SCOPES,
        });
    cachedSheetsClient = sheets({ version: "v4", auth: googleAuth });
  }
  return cachedSheetsClient;
}

function getFresh<T>(slot: CacheSlot<T>): T | undefined {
  if (slot.data !== undefined && Date.now() < slot.expiresAt) {
    return slot.data;
  }
  return undefined;
}

function setCache<T>(slot: CacheSlot<T>, data: T): T {
  slot.data = data;
  slot.expiresAt = Date.now() + CACHE_TTL_MS;
  return data;
}

function invalidateSlot<T>(slot: CacheSlot<T>): void {
  slot.data = undefined;
  slot.expiresAt = 0;
  slot.inflight = undefined;
}

function withCache<T>(slot: CacheSlot<T>, loader: () => Promise<T>): Promise<T> {
  const hit = getFresh(slot);
  if (hit !== undefined) return Promise.resolve(hit);
  if (slot.inflight) return slot.inflight;

  const p = loader()
    .then((data) => setCache(slot, data))
    .finally(() => {
      slot.inflight = undefined;
    });
  slot.inflight = p;
  return p;
}

async function getSheetIdByTitle(title: string): Promise<number | null> {
  try {
    if (!cachedSheetIds) {
      const api = getSheets();
      const meta = await api.spreadsheets.get({
        spreadsheetId: getSpreadsheetId(),
        fields: "sheets.properties(sheetId,title)",
      });
      const map: Record<string, number> = {};
      for (const s of meta.data.sheets ?? []) {
        const t = s.properties?.title;
        const id = s.properties?.sheetId;
        if (t != null && id != null) map[t] = id;
      }
      cachedSheetIds = map;
    }
    return cachedSheetIds[title] ?? null;
  } catch {
    return null;
  }
}

async function deleteRowOrClear(
  sheetTitle: string,
  zeroBasedRowIndex: number,
  clearRangeCols: string
): Promise<void> {
  const api = getSheets();
  const sheetId = await getSheetIdByTitle(sheetTitle);
  if (sheetId !== null) {
    try {
      await api.spreadsheets.batchUpdate({
        spreadsheetId: getSpreadsheetId(),
        requestBody: {
          requests: [
            {
              deleteDimension: {
                range: {
                  sheetId,
                  dimension: "ROWS",
                  startIndex: zeroBasedRowIndex,
                  endIndex: zeroBasedRowIndex + 1,
                },
              },
            },
          ],
        },
      });
      return;
    } catch {
      // フォールバックとしてセルクリアを実行
    }
  }
  await api.spreadsheets.values.clear({
    spreadsheetId: getSpreadsheetId(),
    range: `${sheetTitle}!${clearRangeCols.replace(/\{row\}/g, String(zeroBasedRowIndex + 1))}`,
  });
}

// --- Parsers ---

function parseMembersRows(rows: string[][] | null | undefined): Member[] {
  return (rows ?? [])
    .filter((row) => row[0] && row[1])
    .map((row) => ({ id: row[0], name: row[1] }));
}

function parseMatchesRows(rows: string[][] | null | undefined): Match[] {
  return (rows ?? [])
    .filter((row) => row[0])
    .map((row) => ({
      id: row[0],
      date: row[1],
      team1: [row[2], row[3]].filter(Boolean) as string[],
      team2: [row[4], row[5]].filter(Boolean) as string[],
      score1: Number(row[6]),
      score2: Number(row[7]),
      createdAt: row[8] ?? "",
    }));
}

function parseSessionRows(rows: string[][] | null | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  for (const row of rows ?? []) {
    if (row[0] && row[1]) map[row[0]] = row[1];
  }
  return map;
}

// --- Members ---

async function fetchMembersRaw(): Promise<Member[]> {
  const api = getSheets();
  const res = await api.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: "members!A2:B",
  });
  return parseMembersRows(res.data.values as string[][] | undefined);
}

export async function getMembers(): Promise<Member[]> {
  await connection();
  return withCache(membersSlot, fetchMembersRaw);
}

export async function addMember(name: string): Promise<Member> {
  const api = getSheets();
  const id = crypto.randomUUID();
  await api.spreadsheets.values.append({
    spreadsheetId: getSpreadsheetId(),
    range: "members!A:B",
    valueInputOption: "RAW",
    requestBody: { values: [[id, name]] },
  });
  invalidateSlot(membersSlot);
  return { id, name };
}

export async function deleteMember(id: string): Promise<void> {
  const api = getSheets();
  const res = await api.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: "members!A:B",
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((row) => row[0] === id);
  if (rowIndex === -1) return;

  await deleteRowOrClear("members", rowIndex, "A{row}:B{row}");
  invalidateSlot(membersSlot);
}

// --- Matches ---

async function fetchMatchesRaw(): Promise<Match[]> {
  const api = getSheets();
  const res = await api.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: "matches!A2:I",
  });
  return parseMatchesRows(res.data.values as string[][] | undefined);
}

export async function getMatches(): Promise<Match[]> {
  await connection();
  return withCache(matchesSlot, fetchMatchesRaw);
}

export async function addMatch(
  match: Omit<Match, "id" | "createdAt">
): Promise<Match> {
  const api = getSheets();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await api.spreadsheets.values.append({
    spreadsheetId: getSpreadsheetId(),
    range: "matches!A:I",
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          id,
          match.date,
          match.team1[0] ?? "",
          match.team1[1] ?? "",
          match.team2[0] ?? "",
          match.team2[1] ?? "",
          match.score1,
          match.score2,
          createdAt,
        ],
      ],
    },
  });
  invalidateSlot(matchesSlot);
  return { ...match, id, createdAt };
}

export async function updateMatch(
  match: Pick<Match, "id" | "date" | "team1" | "team2" | "score1" | "score2">
): Promise<void> {
  const api = getSheets();
  const res = await api.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: "matches!A:I",
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((row) => row[0] === match.id);
  if (rowIndex === -1) throw new Error("Match not found");

  await api.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: `matches!B${rowIndex + 1}:H${rowIndex + 1}`,
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          match.date,
          match.team1[0] ?? "",
          match.team1[1] ?? "",
          match.team2[0] ?? "",
          match.team2[1] ?? "",
          match.score1,
          match.score2,
        ],
      ],
    },
  });
  invalidateSlot(matchesSlot);
}

export async function deleteMatch(id: string): Promise<void> {
  const api = getSheets();
  const res = await api.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: "matches!A:I",
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((row) => row[0] === id);
  if (rowIndex === -1) return;

  await deleteRowOrClear("matches", rowIndex, "A{row}:I{row}");
  invalidateSlot(matchesSlot);
}

// --- Sessions ---

async function fetchSessionNamesRaw(): Promise<Record<string, string>> {
  try {
    const api = getSheets();
    const res = await api.spreadsheets.values.get({
      spreadsheetId: getSpreadsheetId(),
      range: "sessions!A2:B",
    });
    return parseSessionRows(res.data.values as string[][] | undefined);
  } catch {
    return {};
  }
}

export async function getSessionNames(): Promise<Record<string, string>> {
  await connection();
  return withCache(sessionsSlot, fetchSessionNamesRaw);
}

export async function setSessionName(date: string, name: string): Promise<void> {
  const api = getSheets();
  const res = await api.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: "sessions!A:B",
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((row) => row[0] === date);

  if (rowIndex === -1) {
    await api.spreadsheets.values.append({
      spreadsheetId: getSpreadsheetId(),
      range: "sessions!A:B",
      valueInputOption: "RAW",
      requestBody: { values: [[date, name]] },
    });
  } else {
    await api.spreadsheets.values.update({
      spreadsheetId: getSpreadsheetId(),
      range: `sessions!A${rowIndex + 1}:B${rowIndex + 1}`,
      valueInputOption: "RAW",
      requestBody: { values: [[date, name]] },
    });
  }
  invalidateSlot(sessionsSlot);
}

// --- Batch Readers (複数シートを1回のHTTP往復で取得) ---

export async function getMatchesAndMembers(): Promise<{
  matches: Match[];
  members: Member[];
}> {
  await connection();
  const cachedMatches = getFresh(matchesSlot);
  const cachedMembers = getFresh(membersSlot);

  if (cachedMatches !== undefined && cachedMembers !== undefined) {
    return { matches: cachedMatches, members: cachedMembers };
  }
  if (cachedMatches !== undefined || cachedMembers !== undefined || matchesSlot.inflight || membersSlot.inflight) {
    const [matches, members] = await Promise.all([
      withCache(matchesSlot, fetchMatchesRaw),
      withCache(membersSlot, fetchMembersRaw),
    ]);
    return { matches, members };
  }

  const batchPromise = (async () => {
    const api = getSheets();
    const res = await api.spreadsheets.values.batchGet({
      spreadsheetId: getSpreadsheetId(),
      ranges: ["matches!A2:I", "members!A2:B"],
    });
    const valueRanges = res.data.valueRanges ?? [];
    const matches = setCache(matchesSlot, parseMatchesRows(valueRanges[0]?.values as string[][] | undefined));
    const members = setCache(membersSlot, parseMembersRows(valueRanges[1]?.values as string[][] | undefined));
    return { matches, members };
  })();

  matchesSlot.inflight = batchPromise.then((r) => r.matches).finally(() => {
    matchesSlot.inflight = undefined;
  });
  membersSlot.inflight = batchPromise.then((r) => r.members).finally(() => {
    membersSlot.inflight = undefined;
  });

  return batchPromise;
}

export async function getMatchesAndSessionNames(): Promise<{
  matches: Match[];
  sessionNames: Record<string, string>;
}> {
  await connection();
  const cachedMatches = getFresh(matchesSlot);
  const cachedSessions = getFresh(sessionsSlot);

  if (cachedMatches !== undefined && cachedSessions !== undefined) {
    return { matches: cachedMatches, sessionNames: cachedSessions };
  }
  if (cachedMatches !== undefined || cachedSessions !== undefined || matchesSlot.inflight || sessionsSlot.inflight) {
    const [matches, sessionNames] = await Promise.all([
      withCache(matchesSlot, fetchMatchesRaw),
      withCache(sessionsSlot, fetchSessionNamesRaw),
    ]);
    return { matches, sessionNames };
  }

  try {
    const api = getSheets();
    const res = await api.spreadsheets.values.batchGet({
      spreadsheetId: getSpreadsheetId(),
      ranges: ["matches!A2:I", "sessions!A2:B"],
    });
    const valueRanges = res.data.valueRanges ?? [];
    const matches = setCache(matchesSlot, parseMatchesRows(valueRanges[0]?.values as string[][] | undefined));
    const sessionNames = setCache(sessionsSlot, parseSessionRows(valueRanges[1]?.values as string[][] | undefined));
    return { matches, sessionNames };
  } catch {
    // sessions シート未作成の場合でも matches は確実に返す
    const [matches, sessionNames] = await Promise.all([
      withCache(matchesSlot, fetchMatchesRaw),
      withCache(sessionsSlot, fetchSessionNamesRaw),
    ]);
    return { matches, sessionNames };
  }
}

// --- LINE Users ---

async function fetchLineUsersMap(): Promise<Record<string, string>> {
  const api = getSheets();
  const res = await api.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: "line_users!A2:C",
  });
  const map: Record<string, string> = {};
  for (const r of res.data.values ?? []) {
    if (r[0] && r[1]) map[r[0]] = r[1];
  }
  return map;
}

export async function getLineUser(lineUserId: string): Promise<{ memberName: string } | null> {
  await connection();
  const map = await withCache(lineUsersSlot, fetchLineUsersMap);
  const memberName = map[lineUserId];
  return memberName ? { memberName } : null;
}

export async function upsertLineUser(
  lineUserId: string,
  memberName: string,
  displayName: string
): Promise<void> {
  const api = getSheets();
  const res = await api.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: "line_users!A:C",
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((r) => r[0] === lineUserId);

  if (rowIndex === -1) {
    await api.spreadsheets.values.append({
      spreadsheetId: getSpreadsheetId(),
      range: "line_users!A:C",
      valueInputOption: "RAW",
      requestBody: { values: [[lineUserId, memberName, displayName]] },
    });
  } else {
    await api.spreadsheets.values.update({
      spreadsheetId: getSpreadsheetId(),
      range: `line_users!A${rowIndex + 1}:C${rowIndex + 1}`,
      valueInputOption: "RAW",
      requestBody: { values: [[lineUserId, memberName, displayName]] },
    });
  }
  invalidateSlot(lineUsersSlot);
}
