/**
 * 11/30 보관함 — 회원 본인의 미리보기·결과 목록 (서버 전용).
 * - 재회 분석: 로그인한 채로 결제 화면까지 간 주문(member.orders) + 확인된 이메일(카카오 인증·이메일 링크)로 신청한 주문
 * - 카톡 분석: 확인된 이메일로 결제한 결과
 * - 사연·상대 정보는 돌려주지 않는다 (제목·상태·날짜·링크만)
 */
import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createPreviewToken } from "@/lib/preview-auth";
import { listChatOrders } from "@/lib/chat/store";
import { chatToken } from "@/lib/chat/auth";
import type { Member } from "@/lib/member-store";

export type BoxItem = {
  kind: "ritual" | "chat";
  order: string;
  title: string;
  badge: string;
  tone: "ready" | "wait" | "preview";
  date: string;
  href: string | null;
  cta: string;
  img: string;
};

const TITLE: Record<string, string> = { message: "월화의 재회 분석", book: "재회의 책 · 심층 리포트", bundle: "재회 분석 + 심층 리포트" };
const kst = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600000);
  return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${String(d.getUTCDate()).padStart(2, "0")}`;
};

type Row = {
  id: string;
  order_number: string;
  product: string | null;
  payment_status: string;
  preview_generated_at: string | null;
  generation_status: string | null;
  review_status: string | null;
  created_at: string;
};

export async function memberBox(m: Member): Promise<BoxItem[]> {
  const sb = getSupabaseAdmin();
  const cols = "id, order_number, product, payment_status, preview_generated_at, generation_status, review_status, created_at";
  const rows = new Map<string, Row>();
  try {
    if (m.orders?.length) {
      const r = await sb.from("ritual_orders").select(cols).in("order_number", m.orders.slice(0, 30));
      for (const x of (r.data ?? []) as unknown as Row[]) rows.set(x.order_number, x);
    }
    if (m.email) {
      const r = await sb.from("ritual_orders").select(cols).eq("email", m.email).order("created_at", { ascending: false }).limit(20);
      for (const x of (r.data ?? []) as unknown as Row[]) rows.set(x.order_number, x);
    }
  } catch {
    /* 목록을 못 읽어도 화면은 열림 */
  }

  const list = [...rows.values()].filter((x) => x.payment_status === "paid" || x.payment_status === "pending");
  const paidIds = list.filter((x) => x.payment_status === "paid").map((x) => x.id);
  const tokens = new Map<string, string>();
  if (paidIds.length) {
    try {
      const r = await sb.from("ritual_results").select("order_id, result_version, approved_at, result_token").in("order_id", paidIds).order("result_version", { ascending: false });
      for (const x of (r.data ?? []) as unknown as { order_id: string; approved_at: string | null; result_token: string | null }[])
        if (!tokens.has(x.order_id) && x.approved_at && x.result_token) tokens.set(x.order_id, x.result_token);
    } catch {
      /* noop */
    }
  }

  const items: (BoxItem & { at: number })[] = [];
  for (const x of list) {
    const title = TITLE[x.product ?? "message"] ?? TITLE.message;
    const at = new Date(x.created_at).getTime();
    if (x.payment_status === "paid") {
      const tok = tokens.get(x.id);
      const ready = !!tok && x.generation_status === "generated" && x.review_status === "approved";
      items.push({
        kind: "ritual",
        order: x.order_number,
        title,
        badge: ready ? "결과 도착" : "결과 준비 중",
        tone: ready ? "ready" : "wait",
        date: kst(x.created_at),
        href: ready ? `/result/${tok}` : null,
        cta: ready ? "결과 보기" : "도착하면 메일로도 알려 드려요",
        img: "/wolhwa/v4/letter.webp",
        at,
      });
    } else if (x.preview_generated_at) {
      const pt = createPreviewToken(x.order_number);
      items.push({
        kind: "ritual",
        order: x.order_number,
        title: "재회 분석 무료 미리보기",
        badge: "미리보기 완료",
        tone: "preview",
        date: kst(x.created_at),
        href: `/apply/preview?order=${encodeURIComponent(x.order_number)}${pt ? `&pt=${encodeURIComponent(pt)}` : ""}`,
        cta: "미리보기 이어 보기",
        img: "/wolhwa/v4/smile.webp",
        at,
      });
    }
  }

  if (m.email) {
    try {
      const cut = Date.now() - 30 * 86400000;
      const chats = (await listChatOrders(600)).filter(
        (o) => o.email?.toLowerCase() === m.email && o.pay_status === "paid" && o.result && o.paid_at && new Date(o.paid_at).getTime() > cut
      );
      for (const o of chats.slice(0, 10)) {
        const t = chatToken("result", o.order_number);
        items.push({
          kind: "chat",
          order: o.order_number,
          title: `카톡 대화 분석${o.result?.type_label ? ` · ${o.result.type_label}` : ""}`,
          badge: "결과 도착",
          tone: "ready",
          date: kst(o.paid_at as string),
          href: t ? `/chat/result/${o.order_number}?t=${encodeURIComponent(t)}` : null,
          cta: "결과 보기",
          img: "/wolhwa/seoa/avatar.webp",
          at: new Date(o.paid_at as string).getTime(),
        });
      }
    } catch {
      /* noop */
    }
  }

  items.sort((a, b) => b.at - a.at);
  return items.map((x) => ({ kind: x.kind, order: x.order, title: x.title, badge: x.badge, tone: x.tone, date: x.date, href: x.href, cta: x.cta, img: x.img }));
}
