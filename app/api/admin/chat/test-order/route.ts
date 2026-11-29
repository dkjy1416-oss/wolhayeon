/**
 * POST /api/admin/chat/test-order — 관리자: 운영자 테스트용 카톡 분석 주문 만들기 (결제 없음)
 * 손님 주문으로 테스트하지 않도록, 운영자 이메일 · 0원 · 예시 결과(가상 대화)로 '결제됨' 주문을 만든다.
 * 운영자 이메일이라 매출·통계에서 빠진다 (isOperatorEmail). 메일은 보내지 않는다.
 * form: track = "on" | "ex"
 */
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { chatOrderNumber, saveChatOrder } from "@/lib/chat/store";
import { chatToken } from "@/lib/chat/auth";
import { SAMPLE_RESULT, SAMPLE_RESULT_EX } from "@/lib/chat/sample-result";
import type { ChatOrder } from "@/lib/chat/types";

export const dynamic = "force-dynamic";

const OPERATOR_TEST_EMAIL = "dkjy1416@naver.com";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false }, { status: 401 });
  const f = await request.formData().catch(() => null);
  const ex = String(f?.get("track") ?? "") === "ex";
  const on = chatOrderNumber();
  const now = new Date().toISOString();
  const order: ChatOrder = {
    order_number: on,
    created_at: now,
    product: "chat",
    amount: 0,
    name: "운영자 테스트",
    email: OPERATOR_TEST_EMAIL,
    birth_year: null,
    guardian_ok: true,
    marketing_ok: false,
    my_side: "right",
    partner_label: "그 사람",
    answers: ex ? { rel: "ex" } : {},
    free_type: "file",
    image_count: 0,
    pay_status: "paid",
    payment_key: `admin-test-${Date.now()}`,
    payment_method: "admin_test",
    paid_at: now,
    gen_status: "done",
    gen_started_at: now,
    result: ex ? SAMPLE_RESULT_EX : SAMPLE_RESULT,
    result_token: chatToken("result", on),
    images_deleted_at: now,
    email_sent_at: null,
    bundle_redeemed_order: null,
    utm: { utm_source: "admin_test" },
    source: "file",
    stats: null,
  };
  if (!(await saveChatOrder(order))) return NextResponse.json({ ok: false, message: "저장 실패" }, { status: 500 });
  return NextResponse.redirect(new URL(`/admin/chat?test=${on}`, request.url), 303);
}
