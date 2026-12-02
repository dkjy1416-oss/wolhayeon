/** 12/02 PrivSafer 상담 신청 수신 */
import { NextResponse } from "next/server";
import { createContact } from "@/lib/privsafer";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const ok = body ? await createContact(body) : false;
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ message: "이름과 연락처가 필요합니다." }, { status: 400 });
}
