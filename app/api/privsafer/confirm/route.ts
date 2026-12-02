/**
 * 12/02 PrivSafer 결제 승인 (토스) — config.js payMode 가 'toss' 이고 클라이언트 키가 들어갔을 때만 쓰임.
 * 금액은 저장된 주문 금액과 같아야 승인.
 */
import { NextResponse } from "next/server";
import { getOrder, saveOrder } from "@/lib/privsafer";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { paymentKey?: string; orderId?: string; amount?: number | string } | null;
  const order = b?.orderId ? await getOrder(String(b.orderId)) : null;
  if (!order || !b?.paymentKey || order.amount !== Number(b.amount)) return NextResponse.json({ message: "주문 금액이 일치하지 않습니다." }, { status: 400 });
  if (order.status === "paid") return NextResponse.json({ ok: true, orderId: order.orderId });
  const secret = process.env.TOSS_SECRET_KEY?.trim();
  if (!secret) return NextResponse.json({ message: "결제 설정이 아직 완료되지 않았습니다." }, { status: 503 });
  const r = await fetch("https://api.tosspayments.com/v1/payments/confirm", {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(secret + ":").toString("base64"), "Content-Type": "application/json" },
    body: JSON.stringify({ paymentKey: b.paymentKey, orderId: order.orderId, amount: order.amount }),
  });
  const data = (await r.json().catch(() => ({}))) as { message?: string };
  if (!r.ok) return NextResponse.json({ message: data.message || "결제 승인 실패" }, { status: 400 });
  await saveOrder({ ...order, status: "paid", paidAt: new Date().toISOString(), paymentKey: b.paymentKey });
  return NextResponse.json({ ok: true, orderId: order.orderId });
}
