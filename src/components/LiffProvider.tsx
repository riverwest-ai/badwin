"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_MY_NAME } from "@/lib/current-member";

type LiffUser = {
  lineUserId: string;
  displayName: string;
  pictureUrl?: string;
  memberName: string | null;
};

type LiffContextType = {
  user: LiffUser | null;
  myName: string;
  liffId: string;
  loading: boolean;
  isLiff: boolean;
  refresh: () => void;
};

const BUILD_LIFF_ID = process.env.NEXT_PUBLIC_LIFF_ID ?? "";

const LiffContext = createContext<LiffContextType>({
  user: null,
  myName: DEFAULT_MY_NAME,
  liffId: BUILD_LIFF_ID,
  loading: true,
  isLiff: false,
  refresh: () => {},
});

export function useLiff() {
  return useContext(LiffContext);
}

export function CurrentMemberName() {
  const { myName } = useLiff();
  return <>{myName}</>;
}

export default function LiffProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<LiffUser | null>(null);
  const [liffId, setLiffId] = useState(BUILD_LIFF_ID);
  const [loading, setLoading] = useState(true);
  const [isLiff, setIsLiff] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        let resolvedLiffId = BUILD_LIFF_ID;
        if (!resolvedLiffId) {
          const cfgRes = await fetch("/api/config");
          if (cfgRes.ok) {
            const cfg = await cfgRes.json();
            resolvedLiffId = cfg.liffId ?? "";
            if (!cancelled && resolvedLiffId) setLiffId(resolvedLiffId);
          }
        }
        if (!resolvedLiffId) {
          return;
        }

        const { initLiff, liff } = await import("@/lib/liff-client");
        const ready = await initLiff(resolvedLiffId);
        if (!ready) return;

        const inLiff = liff.isInClient();
        setIsLiff(inLiff);

        if (!liff.isLoggedIn()) {
          // ブラウザアクセス時はログインを強制しない
          if (inLiff) liff.login();
          setLoading(false);
          return;
        }

        const profile = await liff.getProfile();
        // サーバーからメンバー名の紐付けを取得（未同期ならCookieも設定される）
        const res = await fetch(`/api/line-users?lineUserId=${encodeURIComponent(profile.userId)}`);
        const data = await res.json();

        if (!cancelled) {
          setUser({
            lineUserId: profile.userId,
            displayName: profile.displayName,
            pictureUrl: profile.pictureUrl,
            memberName: data.memberName ?? null,
          });
          if (data.syncedCookie) {
            router.refresh();
          }
        }
      } catch {
        // LIFF初期化失敗（ブラウザ直アクセスなど）は無視
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [tick, router]);

  const myName = user?.memberName || DEFAULT_MY_NAME;

  return (
    <LiffContext.Provider
      value={{
        user,
        myName,
        liffId,
        loading,
        isLiff,
        refresh: () => {
          setTick((t) => t + 1);
          router.refresh();
        },
      }}
    >
      {children}
    </LiffContext.Provider>
  );
}
