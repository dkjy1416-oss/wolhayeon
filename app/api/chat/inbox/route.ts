/**
 * 11/29 카톡 분석 '메일로 보내기'
 * POST   → 1회용 받는 주소 만들기 { ok, token, address }
 * GET    ?t=토큰 → 도착 확인 { ready, files:[{name,url}] } (url 은 2분짜리)
 * DELETE ?t=토큰 → 손님 화면이 파일을 가져간 뒤 바로 삭제
 */
import { NextResponse } from "next/server";
import { INBOX_TOKEN_RE, clearInbox, createInbox, pollInbox } from "@/lib/chat/inbox";

export const dynamic = "force-dynamic";

export async function POST() {
  const r = await createInbox().catch(() => null);
  if (!r) return NextResponse.json({ ok: false }, { status: 503 });
  return NextResponse.json({ ok: true, ...r });
}

export async function GET(request: Request) {
  const t = new URL(request.url).searchParams.get("t") ?? "";
  if (!INBOX_TOKEN_RE.test(t)) return NextResponse.json({ ok: false }, { status: 400 });
  const r = await pollInbox(t).catch(() => ({ ready: false }));
  return NextResponse.json({ ok: true, ...r }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request) {
  const t = new URL(request.url).searchParams.get("t") ?? "";
  if (!INBOX_TOKEN_RE.test(t)) return NextResponse.json({ ok: false }, { status: 400 });
  await clearInbox(t).catch(() => {});
  return NextResponse.json({ ok: true });
}
