/** 12/02 PrivSafer 가입 신청·주문 생성 — 금액은 서버 가격표로 확정 */
import { NextResponse } from "next/server";
import { createOrder } from "@/lib/privsafer";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const o = body ? await createOrder(body) : null;
  if (!o) return NextResponse.json({ message: "주문 정보가 올바르지 않습니다." }, { status: 400 });
  return NextResponse.json({ orderId: o.orderId, amount: o.amount, orderName: `PrivSafer ${o.productName}` });
}
