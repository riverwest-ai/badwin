import Link from "next/link";

/** メンバー未入力の試合がある時だけ出す1行の案内 */
export default function IncompleteNotice({
  count,
  date,
}: {
  count: number;
  date?: string;
}) {
  if (count === 0) return null;
  return (
    <Link
      href={
        date
          ? `/matches/complete?date=${encodeURIComponent(date)}`
          : "/matches/complete"
      }
      className="flex items-center justify-between rounded-xl px-4 py-3 bg-amber-500/10 text-sm text-amber-300 hover:bg-amber-500/20 transition-colors"
    >
      <span>メンバー未入力 {count}試合</span>
      <span>入力する →</span>
    </Link>
  );
}
