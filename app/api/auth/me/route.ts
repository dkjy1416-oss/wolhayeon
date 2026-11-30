/** GET /api/auth/me — 지금 로그인한 회원 (홈 화면 버튼용 · 이메일은 돌려주지 않음) */
import { NextResponse } from "next/server";
import { currentMemberId } from "@/lib/member-auth";
import { getMember } from "@/lib/member-store";

export const dynamic = "force-dynamic";

export async function GET() {
  const id = await currentMemberId();
  const m = id ? await getMember(id) : null;
  return NextResponse.json(
    m ? { ok: true, member: { nickname: m.nickname, provider: m.provider, coupon: m.provider === "kakao" ? (m.coupon_paid_order ? "used" : "available") : "none" } } : { ok: true, member: null },
    { headers: { "Cache-Control": "no-store" } }
  );
}
