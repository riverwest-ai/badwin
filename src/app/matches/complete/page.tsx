import { Suspense } from "react";
import Link from "next/link";
import { getMatchesAndMembers } from "@/lib/sheets";
import { getCurrentMemberName } from "@/lib/current-member-server";
import { todayJstString } from "@/lib/date";
import { Match, Member } from "@/lib/types";
import { ListSkeleton } from "@/components/Skeleton";
import BatchCompleteClient from "@/components/BatchCompleteClient";

async function BatchCompleteContent({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const [sp, myName] = await Promise.all([
    searchParams,
    getCurrentMemberName(),
  ]);
  let matches: Match[] = [];
  let members: Member[] = [];
  try {
    ({ matches, members } = await getMatchesAndMembers());
  } catch {
    // 接続失敗時は空配列
  }
  const todayJst = todayJstString();

  return (
    <BatchCompleteClient
      initialMatches={matches}
      initialMembers={members}
      initialMyName={myName}
      initialDate={sp.date}
      todayJst={todayJst}
    />
  );
}

export default function CompleteMatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/"
          className="text-sm text-gray-500 hover:text-gray-300 transition-colors"
        >
          ← ホームへ戻る
        </Link>
        <h1 className="text-2xl font-bold text-white mt-2">
          メンバーをまとめて補完
        </h1>
        <p className="text-gray-500 text-sm mt-1">
          直近1週間の練習分から、ボタンをポンポン押してパートナー・対戦相手を入力できます
        </p>
      </div>
      <Suspense fallback={<ListSkeleton count={3} />}>
        <BatchCompleteContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
