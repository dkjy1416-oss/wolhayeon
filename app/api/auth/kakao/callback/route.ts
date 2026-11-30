/** GET /api/auth/kakao/callback — 카카오가 돌려보낸 code로 회원 확인 → 가입/로그인 → 쿠키 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { KAKAO_STATE_COOKIE, MEMBER_COOKIE, createMemberToken, kakaoConfig, memberCookieOptions, safeNext } from "@/lib/member-auth";
import { upsertMember } from "@/lib/member-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fail = (why: string) => {
    const r = NextResponse.redirect(new URL(`/me?err=${why}`, url));
    r.cookies.set(KAKAO_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return r;
  };
  const cfg = kakaoConfig();
  if (!cfg) return fail("setup");
  if (url.searchParams.get("error")) return fail("cancel");
  const code = url.searchParams.get("code");
  const store = await cookies();
  const raw = store.get(KAKAO_STATE_COOKIE)?.value ?? "";
  const cut = raw.indexOf("|");
  const state = cut > 0 ? raw.slice(0, cut) : "";
  const next = cut > 0 ? safeNext(raw.slice(cut + 1)) : "/me";
  if (!code || !state || state !== url.searchParams.get("state")) return fail("state");

  try {
    const body = new URLSearchParams({ grant_type: "authorization_code", client_id: cfg.clientId, redirect_uri: cfg.redirectUri, code });
    if (cfg.secret) body.set("client_secret", cfg.secret);
    const tok = await fetch("https://kauth.kakao.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
      body,
      cache: "no-store",
    }).then((r) => r.json() as Promise<{ access_token?: string }>);
    if (!tok.access_token) return fail("token");
    const me = await fetch("https://kapi.kakao.com/v2/user/me", {
      headers: { Authorization: `Bearer ${tok.access_token}` },
      cache: "no-store",
    }).then((r) => r.json() as Promise<{ id?: number; kakao_account?: { profile?: { nickname?: string }; email?: string; is_email_verified?: boolean } }>);
    if (!me.id) return fail("profile");
    const acc = me.kakao_account ?? {};
    const id = `kakao_${me.id}`;
    const saved = await upsertMember({
      id,
      nickname: (acc.profile?.nickname ?? "").slice(0, 40),
      email: acc.email && acc.is_email_verified ? acc.email.toLowerCase() : undefined,
    });
    if (!saved) return fail("save");
    const token = createMemberToken(id);
    if (!token) return fail("setup");
    const res = NextResponse.redirect(new URL(next || "/me", url));
    res.cookies.set(MEMBER_COOKIE, token, memberCookieOptions());
    res.cookies.set(KAKAO_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch {
    return fail("network");
  }
}
