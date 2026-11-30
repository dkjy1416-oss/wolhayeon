/**
 * 회원 저장소 — Supabase Storage 비공개 버킷 (서버 전용). 카톡 분석 저장소와 같은 방식.
 */
import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const BUCKET = "member-private";
let ready = false;

export type Member = {
  id: string; // "kakao_<숫자>" | "email_<해시>"
  provider: "kakao" | "email";
  nickname: string;
  email?: string;
  created_at: string;
  last_login_at: string;
  logins: number;
  /** 11/30 가입 쿠폰: 쿠폰을 붙인 주문 / 쿠폰으로 결제 완료된 주문 */
  coupon_order?: string;
  coupon_paid_order?: string;
  /** 11/30 보관함: 로그인한 채로 결제 화면까지 간 재회 분석 주문 (최근 30개) */
  orders?: string[];
};

async function ensure() {
  if (ready) return;
  const sb = getSupabaseAdmin();
  const got = await sb.storage.getBucket(BUCKET);
  if (got.error) await sb.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 256 * 1024 });
  ready = true;
}

const pathOf = (id: string) => `members/${id.replace(/[^\w-]/g, "")}.json`;

export async function getMember(id: string): Promise<Member | null> {
  await ensure();
  const sign = await getSupabaseAdmin().storage.from(BUCKET).createSignedUrl(pathOf(id), 60);
  if (sign.error || !sign.data?.signedUrl) return null;
  try {
    const r = await fetch(`${sign.data.signedUrl}&cb=${Date.now()}`, { cache: "no-store" });
    return r.ok ? ((await r.json()) as Member) : null;
  } catch {
    return null;
  }
}

export async function saveMember(m: Member): Promise<boolean> {
  await ensure();
  const r = await getSupabaseAdmin()
    .storage.from(BUCKET)
    .upload(pathOf(m.id), new Blob([JSON.stringify(m)], { type: "application/json" }), { upsert: true, contentType: "application/json", cacheControl: "no-cache" });
  return !r.error;
}

/** 첫 로그인 = 가입, 이후 = 로그인 기록 갱신 */
export async function upsertMember(m: { id: string; nickname: string; email?: string; provider?: Member["provider"] }): Promise<Member | null> {
  const now = new Date().toISOString();
  const prev = await getMember(m.id);
  const next: Member = prev
    ? { ...prev, nickname: m.nickname || prev.nickname, email: m.email || prev.email, last_login_at: now, logins: (prev.logins ?? 0) + 1 }
    : { id: m.id, provider: m.provider ?? "kakao", nickname: m.nickname, email: m.email, created_at: now, last_login_at: now, logins: 1 };
  const r = await getSupabaseAdmin()
    .storage.from(BUCKET)
    .upload(pathOf(m.id), new Blob([JSON.stringify(next)], { type: "application/json" }), { upsert: true, contentType: "application/json", cacheControl: "no-cache" });
  return r.error ? null : next;
}

/** 보관함에 주문 연결 (로그인한 회원 본인 목록에만 추가) */
export async function attachMemberOrder(memberId: string, orderNumber: string): Promise<void> {
  const m = await getMember(memberId);
  if (!m || m.orders?.[0] === orderNumber) return;
  const orders = [orderNumber, ...(m.orders ?? []).filter((o) => o !== orderNumber)].slice(0, 30);
  await saveMember({ ...m, orders });
}

/* ---------- 11/30 이메일 로그인 링크 열쇠 (30분) — 메일 앱의 링크 미리 열기에 먼저 쓰여 버리지 않게 30분 안에는 다시 써도 됨 ---------- */
type LoginKey = { email: string; next: string; exp: number };
const keyPath = (k: string) => `login/${k.replace(/[^a-f0-9]/g, "")}.json`;

export async function saveLoginKey(k: string, v: LoginKey): Promise<boolean> {
  await ensure();
  const r = await getSupabaseAdmin()
    .storage.from(BUCKET)
    .upload(keyPath(k), new Blob([JSON.stringify(v)], { type: "application/json" }), { upsert: true, contentType: "application/json", cacheControl: "no-cache" });
  return !r.error;
}

export async function takeLoginKey(k: string): Promise<LoginKey | null> {
  if (!/^[a-f0-9]{48}$/.test(k)) return null;
  await ensure();
  const sb = getSupabaseAdmin().storage.from(BUCKET);
  const sign = await sb.createSignedUrl(keyPath(k), 60);
  if (sign.error || !sign.data?.signedUrl) return null;
  try {
    const r = await fetch(`${sign.data.signedUrl}&cb=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return null;
    const v = (await r.json()) as LoginKey;
    return v.exp > Date.now() ? v : null;
  } catch {
    return null;
  }
}
