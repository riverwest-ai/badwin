import { cookies } from "next/headers";
import { DEFAULT_MY_NAME, MEMBER_COOKIE_NAME } from "./current-member";

export async function getCurrentMemberName(): Promise<string> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(MEMBER_COOKIE_NAME)?.value?.trim();
    return raw || DEFAULT_MY_NAME;
  } catch {
    return DEFAULT_MY_NAME;
  }
}
