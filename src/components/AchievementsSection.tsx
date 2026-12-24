import { ACHIEVEMENT_GROUPS, Achievement } from "@/lib/achievements";
import { formatDateJa } from "@/lib/date";

function Row({ a, showBar = false }: { a: Achievement; showBar?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className={`text-xl ${a.earned || showBar ? "" : "grayscale opacity-40"}`}>
        {a.icon}
      </span>
      <div className="flex-1 min-w-0">
        <div className={`text-sm font-semibold ${a.earned || showBar ? "text-white" : "text-gray-400"}`}>
          {a.title}
        </div>
        <div className="text-xs text-gray-500 mt-0.5">{a.desc}</div>
        {showBar && (
          <div className="h-1 bg-gray-800 rounded-full overflow-hidden mt-2">
            <div
              className="h-full bg-green-500 rounded-full"
              style={{ width: `${(a.current / a.target) * 100}%` }}
            />
          </div>
        )}
      </div>
      <span className={`text-xs shrink-0 tabular-nums ${a.earned ? "text-green-400" : "text-gray-500"}`}>
        {a.earnedDate
          ? `✓ ${formatDateJa(a.earnedDate, "yyyy/M/d")}`
          : `${a.current} / ${a.target}`}
      </span>
    </div>
  );
}

export default function AchievementsSection({
  achievements,
}: {
  achievements: Achievement[];
}) {
  const earnedCount = achievements.filter((a) => a.earned).length;

  // 達成に近いものをカテゴリごとに1つずつ選び、上位3つを「もうすぐ達成」に出す
  const seen = new Set<string>();
  const next = achievements
    .filter((a) => !a.earned && a.current > 0)
    .sort((a, b) => b.current / b.target - a.current / a.target)
    .filter((a) => !seen.has(a.group) && seen.add(a.group))
    .slice(0, 3);

  return (
    <div className="space-y-5">
      <div>
        <span className="text-4xl font-black text-green-400">{earnedCount}</span>
        <span className="text-sm text-gray-500 ml-2">/ {achievements.length} 達成</span>
      </div>

      {next.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-gray-400 mb-2">もうすぐ達成</h2>
          <div className="bg-gray-900 rounded-xl divide-y divide-gray-800">
            {next.map((a) => (
              <Row key={a.id} a={a} showBar />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-sm font-semibold text-gray-400 mb-2">カテゴリ</h2>
        <div className="bg-gray-900 rounded-xl divide-y divide-gray-800">
          {ACHIEVEMENT_GROUPS.map((group) => {
            const items = achievements.filter((a) => a.group === group);
            return (
              <details key={group} className="group">
                <summary className="flex items-center gap-3 px-4 py-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="flex-1 text-sm font-semibold text-white">{group}</span>
                  <span className="text-xs text-gray-500 tabular-nums">
                    {items.filter((a) => a.earned).length} / {items.length}
                  </span>
                  <span className="text-gray-500 transition-transform group-open:rotate-90" aria-hidden>
                    ›
                  </span>
                </summary>
                <div className="border-t border-gray-800 pb-1">
                  {items.map((a) => (
                    <Row key={a.id} a={a} />
                  ))}
                </div>
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}
