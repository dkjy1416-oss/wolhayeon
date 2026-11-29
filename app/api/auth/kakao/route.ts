/** GET /api/auth/kakao?next=/경로 — 카카오 로그인 화면으로 보냄 */
import { NextResponse } from "next/server";
import { KAKAO_STATE_COOKIE, kakaoConfig, memberCookieOptions, newState, safeNext } from "@/lib/member-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cfg = kakaoConfig();
  const url = new URL(request.url);
  if (!cfg) return NextResponse.redirect(new URL("/me?err=setup", url));
  const state = newState();
  const auth = new URL("https://kauth.kakao.com/oauth/authorize");
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("client_id", cfg.clientId);
  auth.searchParams.set("redirect_uri", cfg.redirectUri);
  auth.searchParams.set("state", state);
  const res = NextResponse.redirect(auth);
  res.cookies.set(KAKAO_STATE_COOKIE, `${state}|${safeNext(url.searchParams.get("next"))}`, memberCookieOptions(600));
  return res;
}
