import { Suspense } from "react";
import { getMatches } from "@/lib/sheets";
import { Match } from "@/lib/types";
import IncompleteNotice from "@/components/IncompleteNotice";
import MatchRow from "@/components/MatchRow";
import { ListSkeleton } from "@/components/Skeleton";
import { compareMatchesDesc, formatDateJa, todayJstString } from "@/lib/date";
import { isCompletableMatch } from "@/lib/match-utils";
import { getCurrentMemberName } from "@/lib/current-member-server";

async function MatchList() {
  const myName = await getCurrentMemberName();
  let matches: Match[] = [];
  try {
    matches = await getMatches();
  } catch {
    // 接続失敗時は空
  }
  const today = todayJstString();
  const sorted = [...matches].sort(compareMatchesDesc);
  const dates = [...new Set(sorted.map((m) => m.date))];
  const completableCount = matches.filter((m) =>
    isCompletableMatch(m, today)
  ).length;

  if (sorted.length === 0) {
    return (
      <div className="text-center py-16 text-gray-600">
        <div className="text-4xl mb-3">🏸</div>
        <p>まだ試合が記録されていません</p>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <IncompleteNotice count={completableCount} />
      {dates.map((date) => (
        <section key={date}>
          <h2 className="text-xs font-semibold text-gray-400 mb-2">
            {formatDateJa(date, "yyyy年M月d日(E)")}
          </h2>
          <div className="bg-gray-900 rounded-xl divide-y divide-gray-800">
            {sorted
              .filter((m) => m.date === date)
              .map((m) => (
                <MatchRow
                  key={m.id}
                  match={m}
                  myName={myName}
                  todayJst={today}
                  editable
                />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function MatchesPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-white">試合履歴</h1>
      <Suspense fallback={<ListSkeleton count={5} />}>
        <MatchList />
      </Suspense>
    </div>
  );
}
