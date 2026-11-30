/**
 * 회원(카카오 로그인) 인증 — 서버 전용. 11/29 운영자 요청.
 * 쿠키 = base64url(JSON{id,exp}) + "." + HMAC. 비밀키는 서버 환경변수에서만 파생.
 */
import "server-only";
import { createHmac, createHash, timingSafeEqual, randomBytes } from "crypto";
import { cookies } from "next/headers";

export const MEMBER_COOKIE = "wh_member";
export const KAKAO_STATE_COOKIE = "wh_kakao_state";
export const MEMBER_DAYS = 60;

function key(): string | null {
  const a = process.env.RITUAL_ADMIN_SECRET?.trim();
  const b = process.env.KAKAO_CLIENT_SECRET?.trim() ?? "";
  if (!a || a.length < 16) return null;
  return createHash("sha256").update(`wh-member:${a}:${b}`).digest("hex");
}

const sig = (body: string, k: string) => createHmac("sha256", k).update(body).digest("base64url");

export function createMemberToken(id: string): string | null {
  const k = key();
  if (!k) return null;
  const body = Buffer.from(JSON.stringify({ id, exp: Date.now() + MEMBER_DAYS * 86400000 })).toString("base64url");
  return `${body}.${sig(body, k)}`;
}

export function readMemberToken(token: unknown): string | null {
  const k = key();
  if (!k || typeof token !== "string") return null;
  const [body, s] = token.split(".");
  if (!body || !s) return null;
  const a = createHash("sha256").update(s).digest();
  const b = createHash("sha256").update(sig(body, k)).digest();
  if (!timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as { id?: string; exp?: number };
    if (!p.id || !p.exp || p.exp < Date.now()) return null;
    return p.id;
  } catch {
    return null;
  }
}

export function memberCookieOptions(maxAgeSec = MEMBER_DAYS * 86400) {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: maxAgeSec };
}

export const newState = () => randomBytes(16).toString("hex");

export async function currentMemberId(): Promise<string | null> {
  const store = await cookies();
  return readMemberToken(store.get(MEMBER_COOKIE)?.value);
}

export function kakaoConfig() {
  const clientId = process.env.KAKAO_REST_API_KEY?.trim();
  const secret = process.env.KAKAO_CLIENT_SECRET?.trim();
  const site = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://thewolha.com").replace(/\/$/, "");
  return clientId ? { clientId, secret, redirectUri: `${site}/api/auth/kakao/callback` } : null;
}

/** 로그인 뒤 돌아갈 주소 — 우리 사이트 안 경로만 허용 */
export const safeNext = (n: string | null | undefined) => (n && n.length < 600 && /^\/(?![\/\\])[^\s\\]*$/.test(n) ? n : "/me");
