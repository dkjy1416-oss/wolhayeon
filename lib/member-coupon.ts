/**
 * 11/30 운영자 결정: 카카오로 가입한 회원 첫 결제 3,000원 쿠폰 — 서버 전용.
 * 결제 화면을 만들 때(checkout-state · /apply/complete) 메시지 상품 첫 구매가(12,900원)를 9,900원으로.
 * 한 회원에 한 번: 쿠폰을 붙인 주문이 결제되면 끝. 결제 전 다른 주문으로 옮기면 이전 주문은 원래 가격으로 되돌림.
 */
import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { currentMemberId } from "@/lib/member-auth";
import { getMember, saveMember } from "@/lib/member-store";
import { FIRST_OFFER_PRICE_KRW, KAKAO_COUPON_PRICE_KRW } from "@/lib/ritual-types";

export async function memberCouponState(): Promise<"none" | "available" | "used"> {
  try {
    const id = await currentMemberId();
    if (!id) return "none";
    const m = await getMember(id);
    if (!m || m.provider === "email") return "none"; // 쿠폰은 카카오 가입 회원만
    return m.coupon_paid_order ? "used" : "available";
  } catch {
    return "none";
  }
}

/** price(이 주문에 매길 메시지 가격)에 쿠폰을 적용한 값. 대상이 아니면 그대로 */
export async function withMemberCoupon(orderNumber: string, price: number): Promise<number> {
  if (price !== FIRST_OFFER_PRICE_KRW) return price;
  try {
    const id = await currentMemberId();
    if (!id) return price;
    const m = await getMember(id);
    if (!m || m.provider === "email" || m.coupon_paid_order) return price;
    const sb = getSupabaseAdmin();
    if (m.coupon_order && m.coupon_order !== orderNumber) {
      const prev = await sb.from("ritual_orders").select("payment_status").eq("order_number", m.coupon_order).maybeSingle();
      if (prev.data?.payment_status === "paid") {
        await saveMember({ ...m, coupon_paid_order: m.coupon_order });
        return price;
      }
      /* 결제 안 한 이전 주문의 쿠폰가는 원래 첫 구매가로 되돌림 */
      await sb
        .from("ritual_orders")
        .update({ payment_amount: FIRST_OFFER_PRICE_KRW })
        .eq("order_number", m.coupon_order)
        .eq("payment_status", "pending")
        .eq("payment_amount", KAKAO_COUPON_PRICE_KRW);
    }
    if (m.coupon_order !== orderNumber) await saveMember({ ...m, coupon_order: orderNumber });
    return KAKAO_COUPON_PRICE_KRW;
  } catch {
    return price;
  }
}

/** 결제 완료 뒤 — 쿠폰가로 결제된 주문이면 그 회원 쿠폰을 사용 처리 (회원 쿠키가 없는 결제는 다음 적용 때 확인) */
export async function markMemberCouponPaid(orderNumber: string): Promise<void> {
  try {
    const id = await currentMemberId();
    if (!id) return;
    const m = await getMember(id);
    if (m && m.coupon_order === orderNumber && !m.coupon_paid_order) await saveMember({ ...m, coupon_paid_order: orderNumber });
  } catch {
    /* 다음 적용 때 결제 여부를 다시 확인함 */
  }
}
