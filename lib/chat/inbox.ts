/**
 * 11/29 카톡 분석 '메일로 보내기' (청월당 비교 → 운영자 요청)
 * 손님마다 1회용 받는 주소(kakao-<토큰>@<수신 도메인>)를 주고, Resend 수신 웹훅으로 들어온
 * 대화 파일을 비공개 버킷에 잠깐 두었다가, 손님 화면이 가져가면 바로 지운다. (2시간 지나면 자동 삭제)
 * 숫자 분석은 그대로 손님 휴대폰 안에서 한다 — 서버는 파일을 전달만 한다.
 */
import "server-only";
import { randomInt } from "crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const BUCKET = "chat-inbox";
const TTL_MS = 2 * 3600 * 1000;
export const INBOX_TOKEN_RE = /^[a-z0-9]{12}$/;
const ADDR_RE = /kakao-([a-z0-9]{12})@/i;
const FILE_RE = /\.(txt|csv|zip|json)$/i;
const MAX_FILE = 30 * 1024 * 1024;

let ready = false;
async function bucket() {
  const sb = getSupabaseAdmin();
  if (!ready) {
    const got = await sb.storage.getBucket(BUCKET);
    if (got.error) await sb.storage.createBucket(BUCKET, { public: false, fileSizeLimit: MAX_FILE });
    ready = true;
  }
  return sb.storage.from(BUCKET);
}

export function inboxDomain(): string | null {
  return process.env.CHAT_INBOX_DOMAIN?.trim() || null;
}

/** 새 1회용 주소 — 표시(marker)를 남겨 둔 주소로 온 메일만 받는다 */
export async function createInbox(): Promise<{ token: string; address: string } | null> {
  const domain = inboxDomain();
  if (!domain) return null;
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  let token = "";
  for (let i = 0; i < 12; i++) token += abc[randomInt(abc.length)];
  const b = await bucket();
  const r = await b.upload(`m/${token}.json`, new Blob([JSON.stringify({ at: Date.now() })], { type: "application/json" }), { upsert: true });
  if (r.error) return null;
  void sweepInbox().catch(() => {});
  return { token, address: `kakao-${token}@${domain}` };
}

async function markerAt(token: string): Promise<number | null> {
  const b = await bucket();
  const d = await b.download(`m/${token}.json`);
  if (d.error || !d.data) return null;
  try {
    return Number(JSON.parse(await d.data.text()).at) || null;
  } catch {
    return null;
  }
}

/** Resend 수신 웹훅: email_id 로 Resend API 에서 직접 받아 온다 (웹훅 본문의 내용은 믿지 않음) */
export async function receiveInboundEmail(emailId: string): Promise<"ok" | "skip" | "fail"> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key || !/^[\w-]{8,80}$/.test(emailId)) return "skip";
  const h = { Authorization: `Bearer ${key}` };
  const em = await fetch(`https://api.resend.com/emails/receiving/${emailId}`, { headers: h }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!em) return "fail";
  const to: string[] = ([] as string[]).concat(em.to ?? [], em.cc ?? []).map(String);
  const token = to.map((x) => ADDR_RE.exec(x)?.[1]?.toLowerCase()).find(Boolean);
  if (!token) return "skip";
  const at = await markerAt(token);
  if (!at || Date.now() - at > TTL_MS) return "skip";
  const b = await bucket();
  const list = await fetch(`https://api.resend.com/emails/receiving/${emailId}/attachments`, { headers: h }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const atts: { filename?: string; size?: number; download_url?: string }[] = list?.data ?? [];
  let saved = 0;
  for (const [i, a] of atts.entries()) {
    const name = String(a.filename ?? "");
    if (!FILE_RE.test(name) || !a.download_url || (a.size ?? 0) > MAX_FILE) continue;
    const res = await fetch(a.download_url).catch(() => null);
    if (!res?.ok) continue;
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_FILE) continue;
    const safe = name.replace(/[^\w.\-가-힣 ]/g, "_").slice(-80);
    const up = await b.upload(`f/${token}/${i}-${safe}`, new Blob([buf]), { upsert: true, contentType: "application/octet-stream" });
    if (!up.error) saved++;
  }
  /* 첨부가 없고 본문에 대화가 들어온 경우 (일부 메일 앱) */
  if (!saved && typeof em.text === "string" && em.text.length > 200) {
    const up = await b.upload(`f/${token}/body.txt`, new Blob([em.text], { type: "text/plain" }), { upsert: true });
    if (!up.error) saved++;
  }
  return saved ? "ok" : "skip";
}

/** 손님 화면 폴링: 도착했으면 1분짜리 내려받기 주소 */
export async function pollInbox(token: string): Promise<{ ready: boolean; expired?: boolean; files?: { name: string; url: string }[] }> {
  const at = await markerAt(token);
  if (!at || Date.now() - at > TTL_MS) return { ready: false, expired: true };
  const b = await bucket();
  const ls = await b.list(`f/${token}`);
  const names = (ls.data ?? []).map((x) => x.name).filter((n) => n && !n.startsWith("."));
  if (!names.length) return { ready: false };
  const signed = await b.createSignedUrls(names.map((n) => `f/${token}/${n}`), 120);
  const files = (signed.data ?? []).filter((s) => s.signedUrl).map((s, i) => ({ name: String(s.path ?? names[i]).split("/").pop()!.replace(/^\d+-/, ""), url: s.signedUrl as string }));
  return { ready: files.length > 0, files };
}

/** 손님 화면이 가져간 뒤 바로 삭제 */
export async function clearInbox(token: string): Promise<void> {
  const b = await bucket();
  const ls = await b.list(`f/${token}`);
  const paths = (ls.data ?? []).map((x) => `f/${token}/${x.name}`);
  await b.remove([...paths, `m/${token}.json`]);
}

/** 2시간 지난 주소·파일 정리 (새 주소를 만들 때마다 가볍게) */
async function sweepInbox(): Promise<void> {
  const b = await bucket();
  const ls = await b.list("m", { limit: 200, sortBy: { column: "created_at", order: "asc" } });
  const old = (ls.data ?? []).filter((x) => x.created_at && Date.now() - new Date(x.created_at).getTime() > TTL_MS).slice(0, 30);
  for (const x of old) await clearInbox(x.name.replace(/\.json$/, ""));
}
