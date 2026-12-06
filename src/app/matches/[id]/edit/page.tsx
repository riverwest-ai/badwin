import { Suspense } from "react";
import { getMatchesAndMembers } from "@/lib/sheets";
import { getCurrentMemberName } from "@/lib/current-member-server";
import { notFound } from "next/navigation";
import Link from "next/link";
import EditMatchForm from "./EditMatchForm";
import { CardSkeleton } from "@/components/Skeleton";

async function EditMatchContent({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, myName, { matches, members }] = await Promise.all([
    params,
    getCurrentMemberName(),
    getMatchesAndMembers(),
  ]);
  const match = matches.find((m) => m.id === id);
  if (!match) notFound();

  return (
    <EditMatchForm
      match={match}
      members={members}
      recentMatches={matches}
      initialMyName={myName}
    />
  );
}

export default function EditMatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <Link href="/matches" className="text-sm text-gray-500 hover:text-gray-300 transition-colors">
          ← 試合履歴
        </Link>
        <h1 className="text-2xl font-bold text-white mt-2">試合を編集する</h1>
        <p className="text-gray-500 text-sm mt-1">記録を修正しよう</p>
      </div>
      <Suspense fallback={<CardSkeleton />}>
        <EditMatchContent params={params} />
      </Suspense>
    </div>
  );
}
