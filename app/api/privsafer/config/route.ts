/** 12/02 PrivSafer 랜딩에서 쓰는 토스 클라이언트 키 (공개 키 · 월하연과 같은 가맹점) */
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ clientKey: process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim() || "" }, { headers: { "Cache-Control": "no-store" } });
}
