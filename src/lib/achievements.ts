import { MyMatch, calcFormScore, isDeuce, isShutoutWin } from "./stats";

export const ACHIEVEMENT_GROUPS = [
  "勝利数",
  "試合数",
  "連勝",
  "勝ち方",
  "練習",
  "仲間・ライバル",
  "フォームスコア",
] as const;

export type AchievementGroup = (typeof ACHIEVEMENT_GROUPS)[number];

export type Achievement = {
  id: string;
  group: AchievementGroup;
  icon: string;
  title: string;
  desc: string;
  earned: boolean;
  earnedDate?: string;
  current: number;
  target: number;
};

// 試合を古い順に処理しながら積み上げる累計。どの値も減ることはない。
type Progress = {
  games: number;
  wins: number;
  bestStreak: number;
  shutouts: number;
  loveGames: number;
  closeWins: number;
  onePointWins: number;
  deuceWins: number;
  streakStops: number; // 3連敗以上を止めた勝利
  revenges: number; // 直前の対戦で負けた相手への勝利
  days: number;
  maxGamesInDay: number;
  maxWinsInDay: number;
  perfectDays: number; // 3試合以上して全勝した日
  partners: number;
  winPartners: number;
  bestDuoWins: number; // 同じパートナーとの最多勝利数
  beaten: number;
  bestForm: number;
};

type Def = {
  id: string;
  icon: string;
  title: string;
  desc: string;
  target: number;
  value: (p: Progress) => number;
};

type Tier = [id: string, icon: string, title: string, target: number];

// 同じ指標で目標値だけが違う実績をまとめて作る
function tiers(
  value: Def["value"],
  desc: (target: number) => string,
  list: Tier[]
): Def[] {
  return list.map(([id, icon, title, target]) => ({
    id, icon, title, target, value, desc: desc(target),
  }));
}

const DEFS: Record<AchievementGroup, Def[]> = {
  勝利数: tiers((p) => p.wins, (n) => (n === 1 ? "はじめて試合に勝つ" : `通算${n}勝する`), [
    ["first-win", "🏸", "初勝利", 1],
    ["wins-10", "🌱", "10勝", 10],
    ["wins-30", "👍", "30勝", 30],
    ["wins-50", "💪", "50勝", 50],
    ["wins-100", "👑", "100勝", 100],
    ["wins-200", "🏆", "200勝", 200],
    ["wins-300", "💎", "300勝", 300],
    ["wins-500", "🌟", "500勝", 500],
  ]),
  試合数: tiers((p) => p.games, (n) => `通算${n}試合に出場する`, [
    ["games-10", "👟", "10試合", 10],
    ["games-50", "🚶", "50試合", 50],
    ["games-100", "🏃", "100試合", 100],
    ["games-300", "⛰️", "300試合", 300],
    ["games-500", "🚀", "500試合", 500],
    ["games-1000", "🌌", "1000試合", 1000],
  ]),
  連勝: tiers((p) => p.bestStreak, (n) => `${n}連勝する`, [
    ["streak-3", "🔥", "3連勝", 3],
    ["streak-5", "⚡", "5連勝", 5],
    ["streak-7", "🎰", "7連勝", 7],
    ["streak-10", "🌪️", "10連勝", 10],
    ["streak-15", "🐉", "15連勝", 15],
  ]),
  勝ち方: [
    ...tiers(
      (p) => p.shutouts,
      (n) => `相手を大きく抑えて${n}回勝つ(21点:10点以下/15点:7点以下)`,
      [
        ["shutout", "✋", "完封級", 1],
        ["shutout-10", "🧱", "鉄壁", 10],
        ["shutout-30", "🏰", "要塞", 30],
      ]
    ),
    ...tiers((p) => p.loveGames, () => "相手を0点に抑えて勝つ", [
      ["love-game", "🥚", "パーフェクトゲーム", 1],
    ]),
    ...tiers((p) => p.closeWins, (n) => `2点差以内で${n}回勝つ`, [
      ["close-10", "🎯", "接戦ハンター", 10],
      ["close-30", "🦅", "接戦の鬼", 30],
    ]),
    ...tiers((p) => p.onePointWins, () => "1点差で勝つ", [
      ["one-point", "🍃", "紙一重", 1],
    ]),
    ...tiers((p) => p.deuceWins, (n) => `デュースにもつれた試合に${n}回勝つ`, [
      ["deuce-1", "😤", "粘り勝ち", 1],
      ["deuce-5", "🧊", "デュース職人", 5],
      ["deuce-20", "🗿", "鋼のメンタル", 20],
    ]),
    ...tiers((p) => p.streakStops, (n) => `3連敗以上を${n}回止める`, [
      ["stopper-1", "🌅", "連敗ストップ", 1],
      ["stopper-5", "🔄", "切り替え上手", 5],
    ]),
  ],
  練習: [
    ...tiers((p) => p.days, (n) => `${n}日練習に参加する`, [
      ["days-5", "📅", "5日参加", 5],
      ["days-20", "🎒", "20日参加", 20],
      ["days-50", "🏠", "50日参加", 50],
      ["days-100", "🎖️", "100日参加", 100],
    ]),
    ...tiers((p) => p.maxGamesInDay, (n) => `1日に${n}試合する`, [
      ["day-games-8", "🔋", "スタミナ自慢", 8],
      ["day-games-12", "🦾", "鉄人", 12],
    ]),
    ...tiers((p) => p.maxWinsInDay, (n) => `1日に${n}勝する`, [
      ["day-wins-5", "☀️", "絶好調", 5],
      ["day-wins-8", "🎆", "無双の日", 8],
    ]),
    ...tiers((p) => p.perfectDays, (n) => `3試合以上して全勝した日を${n}日つくる(翌日に確定)`, [
      ["perfect-day", "💯", "全勝デー", 1],
      ["perfect-day-5", "🌈", "全勝コレクター", 5],
    ]),
  ],
  "仲間・ライバル": [
    ...tiers((p) => p.partners, (n) => `${n}人とペアを組む`, [
      ["partners-5", "🤝", "顔なじみ", 5],
      ["partners-10", "🎉", "みんなの相棒", 10],
    ]),
    ...tiers((p) => p.winPartners, (n) => `${n}人のパートナーと勝つ`, [
      ["win-partners-5", "🧩", "合わせ上手", 5],
    ]),
    ...tiers((p) => p.bestDuoWins, (n) => `同じパートナーと${n}勝する`, [
      ["duo-10", "👯", "名コンビ", 10],
      ["duo-30", "💞", "最強ペア", 30],
    ]),
    ...tiers((p) => p.beaten, (n) => `${n}人の相手に勝つ`, [
      ["beaten-5", "⚔️", "挑戦者", 5],
      ["beaten-10", "🗡️", "十人斬り", 10],
      ["beaten-20", "🥷", "道場破り", 20],
    ]),
    ...tiers((p) => p.revenges, (n) => `前回負けた相手に${n}回勝つ`, [
      ["revenge-1", "👊", "リベンジ", 1],
      ["revenge-10", "🥊", "倍返し", 10],
    ]),
  ],
  フォームスコア: tiers((p) => p.bestForm, (n) => `フォームスコア${n}に到達する`, [
    ["form-1100", "📈", "上り調子", 1100],
    ["form-1300", "🎈", "急上昇", 1300],
    ["form-1500", "🛫", "高みへ", 1500],
    ["form-2000", "🪐", "別次元", 2000],
  ]),
};

const ALL_DEFS = ACHIEVEMENT_GROUPS.flatMap((group) =>
  DEFS[group].map((def) => ({ ...def, group }))
);

/**
 * @param myMatches 古い順の自分の試合
 * @param today 今日(YYYY-MM-DD)。まだ終わっていない当日を「全勝デー」に数えないために使う
 */
export function calcAchievements(myMatches: MyMatch[], today: string): Achievement[] {
  const p: Progress = {
    games: 0, wins: 0, bestStreak: 0, shutouts: 0, loveGames: 0,
    closeWins: 0, onePointWins: 0, deuceWins: 0, streakStops: 0, revenges: 0,
    days: 0, maxGamesInDay: 0, maxWinsInDay: 0, perfectDays: 0,
    partners: 0, winPartners: 0, bestDuoWins: 0, beaten: 0, bestForm: 0,
  };
  const earnedDates = new Map<string, string>();
  const record = (date: string) => {
    for (const d of ALL_DEFS) {
      if (!earnedDates.has(d.id) && d.value(p) >= d.target) earnedDates.set(d.id, date);
    }
  };

  const form = calcFormScore(myMatches);
  const partners = new Set<string>();
  const duoWins = new Map<string, number>();
  const beaten = new Set<string>();
  const lastResult = new Map<string, boolean>(); // 相手ごとの直前の勝敗
  let winRun = 0;
  let lossRun = 0;
  let dayGames = 0;
  let dayWins = 0;

  myMatches.forEach((m, i) => {
    if (m.date !== myMatches[i - 1]?.date) {
      p.days++;
      dayGames = 0;
      dayWins = 0;
    }
    p.games++;
    dayGames++;
    p.bestForm = Math.max(p.bestForm, form[i].score);
    if (m.partner) partners.add(m.partner);

    if (m.won) {
      p.wins++;
      dayWins++;
      winRun++;
      if (lossRun >= 3) p.streakStops++;
      lossRun = 0;
      if (isShutoutWin(m)) p.shutouts++;
      if (m.oppScore === 0) p.loveGames++;
      if (m.margin <= 2) p.closeWins++;
      if (m.margin === 1) p.onePointWins++;
      if (isDeuce(m)) p.deuceWins++;
      if (m.partner) duoWins.set(m.partner, (duoWins.get(m.partner) ?? 0) + 1);
      if (m.opponents.some((o) => lastResult.get(o) === false)) p.revenges++;
      m.opponents.forEach((o) => beaten.add(o));
    } else {
      winRun = 0;
      lossRun++;
    }
    m.opponents.forEach((o) => lastResult.set(o, m.won));

    p.bestStreak = Math.max(p.bestStreak, winRun);
    p.maxGamesInDay = Math.max(p.maxGamesInDay, dayGames);
    p.maxWinsInDay = Math.max(p.maxWinsInDay, dayWins);
    p.partners = partners.size;
    p.winPartners = duoWins.size;
    p.bestDuoWins = Math.max(0, ...duoWins.values());
    p.beaten = beaten.size;

    const isLastOfDay = m.date !== myMatches[i + 1]?.date;
    if (isLastOfDay && m.date < today && dayGames >= 3 && dayWins === dayGames) {
      p.perfectDays++;
    }
    record(m.date);
  });

  return ALL_DEFS.map(({ value, ...d }) => ({
    ...d,
    earned: earnedDates.has(d.id),
    earnedDate: earnedDates.get(d.id),
    current: Math.min(value(p), d.target),
  }));
}
