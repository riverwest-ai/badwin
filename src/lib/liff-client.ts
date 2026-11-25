import liff from "@line/liff";

const BUILD_LIFF_ID = process.env.NEXT_PUBLIC_LIFF_ID ?? "";

let initialized = false;

export async function initLiff(runtimeLiffId?: string) {
  if (initialized) return true;
  const liffId = (runtimeLiffId || BUILD_LIFF_ID).trim();
  if (!liffId) return false;
  await liff.init({ liffId });
  initialized = true;
  return true;
}

export async function getLiffProfile(runtimeLiffId?: string) {
  const ok = await initLiff(runtimeLiffId);
  if (!ok) return null;
  if (!liff.isLoggedIn()) {
    liff.login();
    return null;
  }
  return liff.getProfile();
}

export function isInLiff() {
  return liff.isInClient();
}

export { liff };
