import { Suspense } from "react";
import { getMatchesAndMembers } from "@/lib/sheets";
import { getCurrentMemberName } from "@/lib/current-member-server";
import { compareMatchesDesc } from "@/lib/date";
import { Match, Member } from "@/lib/types";
import MatchForm from "@/components/MatchForm";
import { CardSkeleton } from "@/components/Skeleton";

async function NewMatchContent() {
  const myName = await getCurrentMemberName();
  let matches: Match[] = [];
  let members: Member[] = [];
  try {
    ({ matches, members } = await getMatchesAndMembers());
  } catch {
    // 接続失敗時は空配列
  }

  const recentMatches = [...matches].sort(compareMatchesDesc).slice(0, 30);

  return (
    <MatchForm
      mode="create"
      members={members}
      recentMatches={recentMatches}
      initialMyName={myName}
    />
  );
}

export default function NewMatchPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">試合を記録する</h1>
        <p className="text-gray-500 text-sm mt-1">今日の戦績を残そう</p>
      </div>
      <Suspense fallback={<CardSkeleton />}>
        <NewMatchContent />
      </Suspense>
    </div>
  );
}
