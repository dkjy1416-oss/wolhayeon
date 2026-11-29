/**
 * POST /api/chat/inbox/webhook — Resend 수신(email.received) 웹훅
 * 본문의 email_id 만 쓰고, 내용·첨부는 Resend API 에서 직접 받아 온다 (위조된 웹훅으로 파일을 넣을 수 없음).
 * 1회용 주소(표시가 남아 있는 주소)로 온 메일만 저장한다.
 */
import { NextResponse } from "next/server";
import { receiveInboundEmail } from "@/lib/chat/inbox";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (body?.type !== "email.received") return NextResponse.json({ ok: true, skip: true });
  const id = String(body?.data?.email_id ?? body?.data?.id ?? "");
  const r = await receiveInboundEmail(id).catch(() => "fail" as const);
  /* 실패해도 200 — Resend 재시도로 같은 메일이 반복 저장되지 않게 (손님 화면에는 '파일로 올리기' 안내가 있음) */
  return NextResponse.json({ ok: r !== "fail", r });
}
