"use client";

/**
 * 11/17 운영자 요청: '주문 확인' 화면 없이, 미리보기에서 [결제하기]를 누르면 그 자리에서 결제 시트가 아래에서 올라온다.
 * - 결제 정보·상품 변경은 /api/orders/checkout (서버가 금액을 정함)
 * - 결제창에서 취소하고 돌아오면(?cancelled=1) 시트를 다시 열고 월화 팝업
 * - 관리자 로그인 + 운영자 테스트 주문이면 '관리자 무료로 전체 결과 보기'
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import PackSheet, { type PackOption } from "@/components/pay/PackSheet";
import TossCheckout from "@/components/pay/TossCheckout";
import { loadTossPayments } from "@tosspayments/tosspayments-sdk";
import { preconnect } from "react-dom";
import InAppBrowserNotice from "@/components/pay/InAppBrowserNotice";
import { logPayEvent } from "@/lib/pay-events";
import { loadWant } from "@/lib/purchase-intent";
import { RITUAL_REGULAR_PRICE_KRW, RITUAL_PRICE_KRW, KAKAO_COUPON_PRICE_KRW, BUNDLE_REGULAR_PRICE_KRW, BOOK_PRICE_KRW } from "@/lib/ritual-types";
import { CHAT_PRICE_KRW, CHAT_BUNDLE_PRICE_KRW, CHAT_ALL_PRICE_KRW } from "@/lib/chat/types";

/* 11/29 대표 결정: 결제 팝업 3단 (재회 분석 / 추천 묶음 / 전부 받기 49,900원).
   'combo'(재회+카톡)·'all'(전부)은 카톡 패키지 주문(WC-)으로 결제받고, 승인되면 이 재회 주문을 함께 결제 완료로 (all 은 재회+책 패키지로). */
type SheetProduct = "message" | "bundle" | "combo" | "all";
const isWc = (k: SheetProduct) => k === "combo" || k === "all";

type Ready = {
  ok: true;
  status: string;
  product: "message" | "bundle" | "book";
  amount: number;
  amountValid: boolean;
  regular: number;
  orderName: string;
  title: string;
  messagePrice: number;
  bundlePrice: number;
  offerEndsAt: number | null;
  paymentsOpen: boolean;
  bookSales: boolean;
  adminFree: boolean;
  memberCoupon?: "none" | "available" | "used";
};

export default function PreviewPaySheet({
  orderNumber,
  open,
  product,
  startCancelled = false,
  onClose,
  highlights = [],
  sheetTitle,
}: {
  orderNumber: string;
  open: boolean;
  product: "message" | "bundle";
  startCancelled?: boolean;
  onClose: () => void;
  /** 11/20: 유형별 핵심 결과 3개 */
  highlights?: string[];
  /** 11/23 지시문 P1: '리추얼' 대신 받는 것을 제목으로 (재회 분석 단독일 때만) */
  sheetTitle?: string;
}) {
  /* 11/29: 3단 팝업에서는 제목·핵심 결과 줄을 쓰지 않음 (부르는 쪽 호환용으로 받기만 함) */
  void highlights;
  void sheetTitle;
  const clientKey = (process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? "").trim();
  const [data, setData] = useState<Ready | null>(null);
  /* 11/23: 재회 분석 + 카톡 분석 묶음(29,900원) — 결제는 카톡 패키지 주문(WC-)으로 받는다 */
  const [want, setWant] = useState<SheetProduct>(() => {
    try {
      const q = typeof window !== "undefined" ? new URL(window.location.href).searchParams.get("pay") : null;
      if (q === "combo" || q === "all") return q;
      /* 책 소개 페이지에서 '전부 받기'를 고르고 온 손님 */
      return loadWant() === "all" ? "all" : product;
    } catch {
      return product;
    }
  });
  const [combo, setCombo] = useState<{ kind: SheetProduct; orderNumber: string; amount: number; regular: number; orderName: string } | null>(null);
  const loadCombo = useCallback(async (kind: SheetProduct) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/chat/combo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: orderNumber, kind: kind === "all" ? "all" : "combo" }),
      });
      const j = await r.json().catch(() => null);
      if (!j?.ok) throw new Error(j?.message ?? "");
      setCombo({ kind, orderNumber: j.orderNumber, amount: j.amount, regular: j.regular, orderName: j.orderName });
      logPayEvent(orderNumber, "pay_sheet_ready", kind);
    } catch (e) {
      setErr((e instanceof Error && e.message) || "묶음 결제 정보를 불러오지 못했어요. 다시 시도해 주세요.");
      logPayEvent(orderNumber, "pay_sheet_ready", "error");
    } finally {
      setBusy(false);
    }
  }, [orderNumber]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [freeBusy, setFreeBusy] = useState(false);
  const viewed = useRef(false);

  useEffect(() => {
    setWant((w) => (isWc(w) ? w : product));
  }, [product, open]);

  /* 11/21: 결제 시트가 늦게 뜬다 → 미리보기를 보는 동안 결제 정보와 토스 결제 모듈을 미리 준비해 둔다.
     (미리 불러온 것은 관리자 퍼널에 기록하지 않음 — 시트를 열 때만 pay_sheet_ready 기록) */
  const fetchedAt = useRef(0);
  const prefetched = useRef(false);
  const load = useCallback(
    async (p: "message" | "bundle", silent = false) => {
      if (!silent) setBusy(true);
      setErr(null);
      try {
        const r = await fetch(`/api/orders/checkout?order=${encodeURIComponent(orderNumber)}&product=${p}`, { cache: "no-store" });
        const j = await r.json();
        if (j?.ok && typeof j.redirect === "string") {
          window.location.href = j.redirect;
          return;
        }
        if (!j?.ok) {
          if (silent) return;
          setErr("결제 정보를 불러오지 못했어요. 다시 시도해 주세요.");
          logPayEvent(orderNumber, "pay_sheet_ready", "error");
          return;
        }
        setData(j as Ready);
        fetchedAt.current = Date.now();
        if (!silent) logPayEvent(orderNumber, "pay_sheet_ready", p);
      } catch {
        if (silent) return;
        setErr("결제 정보를 불러오지 못했어요. 다시 시도해 주세요.");
        logPayEvent(orderNumber, "pay_sheet_ready", "error");
      } finally {
        if (!silent) setBusy(false);
      }
    },
    [orderNumber]
  );

  /* 화면에 들어오고 잠시 뒤(첫 화면 그리기를 방해하지 않게) 미리 준비 */
  useEffect(() => {
    try {
      preconnect("https://js.tosspayments.com");
      preconnect("https://api.tosspayments.com");
      preconnect("https://pay.toss.im");
    } catch {
      /* 무시 */
    }
    const t = window.setTimeout(() => {
      if (prefetched.current) return;
      prefetched.current = true;
      if (clientKey) loadTossPayments(clientKey).catch(() => {});
      void load(product, true);
    }, 1200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    if (isWc(want)) {
      if (!data) void load("message");
      if (!combo || combo.kind !== want) void loadCombo(want);
    } else if (!data || data.product !== want) void load(want as "message" | "bundle");
    else {
      /* 미리 받아 둔 정보로 바로 그리고, 오래됐으면 조용히 새로 받기 */
      logPayEvent(orderNumber, "pay_sheet_ready", want);
      if (Date.now() - fetchedAt.current > 120_000) void load(want as "message" | "bundle", true);
    }
    /* 결제 화면 도달 기록(관리자 퍼널 '결제 화면') — 열 때 한 번 */
    if (!viewed.current) {
      viewed.current = true;
      logPayEvent(orderNumber, "pay_page_view", "sheet");
    }
    logPayEvent(orderNumber, "pay_sheet", "open");
    /* 결제창(휴대폰은 새 화면)에서 취소하면 이 미리보기로 돌아오게 주소를 기억 */
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete("cancelled");
      sessionStorage.setItem(`wh_pay_return_${orderNumber}`, u.toString());
    } catch {
      /* 저장 안 되면 결제 화면으로 돌아감 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, want]);

  const select = (k: SheetProduct) => {
    if (k === want) return;
    setWant(k);
  };

  const freePass = async () => {
    if (freeBusy) return;
    setFreeBusy(true);
    try {
      const r = await fetch("/api/admin/free-pass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber }),
      });
      const j = await r.json().catch(() => null);
      if (j?.ok && typeof j.redirect === "string") window.location.href = j.redirect;
      else setErr("관리자 무료 보기를 처리하지 못했어요.");
    } finally {
      setFreeBusy(false);
    }
  };

  const ready = data && data.product !== "book" ? data : null;
  /* 취소 복귀 팝업은 처음 그린 결제 영역에서 한 번만 (상품을 바꿔 다시 그릴 때 또 뜨지 않게) */
  const firstKey = useRef<string | null>(null);
  const isCombo = isWc(want);
  const comboOk = combo && combo.kind === want ? combo : null;
  const tossKey = isCombo ? (comboOk ? `${want}-${comboOk.orderNumber}` : "") : ready ? `${ready.product}-${ready.amount}` : "";
  if (tossKey && firstKey.current === null) firstKey.current = tossKey;
  const messagePrice = ready?.messagePrice ?? 0;
  /* 두 번째 선택지: 책 패키지로 들어온 손님은 재회+책, 그 밖엔 손님마다 무작위 (재회+카톡 / 재회+책) */
  const second = useRef<"combo" | "bundle">(product === "bundle" ? "bundle" : Math.random() < 0.5 ? "combo" : "bundle");
  const sec: "combo" | "bundle" = second.current === "bundle" && ready && !ready.bookSales ? "combo" : second.current;
  const options: PackOption[] = ready
    ? [
        { key: "message", name: "월화의 재회 분석", desc: "내 사연으로 쓴 편지 · 연락 기준 · 24시간·7일·21일 가이드", price: messagePrice, regular: RITUAL_REGULAR_PRICE_KRW },
        sec === "combo"
          ? { key: "combo", name: "재회 분석 + 카톡 분석", desc: "카톡 대화로 보는 그 사람 마음 · 다음에 보낼 메시지 3개까지 (대화는 결제 후 올려요)", price: CHAT_BUNDLE_PRICE_KRW, regular: RITUAL_REGULAR_PRICE_KRW + CHAT_PRICE_KRW, badge: "추천" }
          : { key: "bundle", name: "재회 분석 + 심층 리포트", desc: "내 사연으로 만든 120쪽 심층 리포트까지", price: ready.bundlePrice, regular: BUNDLE_REGULAR_PRICE_KRW, badge: "추천" },
        { key: "all", name: "전부 받기 패키지", desc: "재회 분석 + 카톡 분석 + 120쪽 심층 리포트 (카톡 대화는 결제 후 올려요)", price: CHAT_ALL_PRICE_KRW, regular: RITUAL_REGULAR_PRICE_KRW + CHAT_PRICE_KRW + BOOK_PRICE_KRW },
      ]
    : [];
  /* 11/30 운영자 요청(B-1): 손님이 누른 상품(19,900원)을 그대로 기본 선택 — 42,900원이 미리 골라져 있으면 가격에 놀라 이탈.
     예전 '추천(두 번째) 자동 선택'은 뺌. 주소(?pay=)·'전부 받기'로 들어온 경우는 위 초기값 그대로. */

  /* 미리보기 화면의 fade-in(transform) 안에서는 fixed 가 화면이 아니라 페이지 맨 아래에 붙는다
     → 시트는 body 바로 아래에 그린다 */
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <PackSheet
      open={open}
      onClose={onClose}
      service="ritual"
      options={options}
      selected={want === "bundle" && sec === "combo" ? "combo" : want}
      onSelect={(k) => select(k as SheetProduct)}
      busy={busy}
    >
      {err && (
        <div className="mb-3 rounded-xl bg-thread/10 px-4 py-3 text-center text-[0.84rem] text-thread">
          <p>{err}</p>
          <button
            type="button"
            onClick={() => void (isWc(want) ? loadCombo(want) : load(want as "message" | "bundle"))}
            disabled={busy}
            className="mt-2 min-h-11 rounded-full border border-thread/50 px-5 text-[0.84rem] font-semibold disabled:opacity-60"
          >
            {busy ? "다시 불러오는 중…" : "다시 시도"}
          </button>
        </div>
      )}
      {!ready ? (
        <p className="py-6 text-center text-[0.86rem] text-ivory-dim">{busy ? "결제 정보를 불러오는 중…" : ""}</p>
      ) : ready.status === "paid" ? (
        <p className="py-6 text-center text-[0.9rem] text-ivory">이미 결제가 끝난 주문이에요. 결과는 메일의 링크로 열 수 있어요.</p>
      ) : !ready.paymentsOpen || !clientKey || !ready.amountValid ? (
        <p className="py-6 text-center text-[0.9rem] text-ivory-dim">지금은 결제를 진행할 수 없어요. 잠시 후 다시 시도해 주세요.</p>
      ) : (
        <>
          {ready.adminFree && (
            <button
              type="button"
              onClick={freePass}
              disabled={freeBusy}
              className="mb-4 flex h-12 w-full items-center justify-center rounded-full border-2 border-dashed border-thread/60 text-[0.9rem] font-semibold text-thread disabled:opacity-60"
            >
              {freeBusy ? "처리 중…" : "관리자 · 결제 없이 전체 결과 보기"}
            </button>
          )}
          {/* 11/30 카카오 가입 쿠폰 3,000원 (재회 분석 첫 구매가 12,900 → 9,900원) */}
          {want === "message" && ready.messagePrice === KAKAO_COUPON_PRICE_KRW ? (
            <p className="mb-3 rounded-xl bg-[#fee500]/90 px-4 py-2.5 text-center text-[0.84rem] font-semibold text-black/85">카카오 가입 쿠폰 3,000원이 적용됐어요</p>
          ) : want === "message" && ready.memberCoupon === "none" && ready.messagePrice === RITUAL_PRICE_KRW ? (
            <a
              href={`/api/auth/kakao?next=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname + window.location.search : "/me")}`}
              className="mb-3 flex items-center justify-center gap-1.5 rounded-xl bg-[#fee500] px-4 py-2.5 text-[0.86rem] font-semibold text-black/85"
            >
              카카오로 3초 가입하고 3,000원 더 할인 ({KAKAO_COUPON_PRICE_KRW.toLocaleString()}원)
            </a>
          ) : null}
          <InAppBrowserNotice orderNumber={orderNumber} />
          {isCombo ? (
            comboOk ? (
              <TossCheckout
                key={tossKey}
                clientKey={clientKey}
                orderNumber={comboOk.orderNumber}
                amount={comboOk.amount}
                orderName={comboOk.orderName}
                successPath="/chat/payment/success"
                failPath="/chat/payment/fail"
                offerEndsAt={ready.offerEndsAt}
                regular={comboOk.regular}
                startCancelled={startCancelled && tossKey === firstKey.current}
                hideStickyBar
              />
            ) : (
              <p className="py-4 text-center text-[0.86rem] text-ivory-dim">{busy ? "묶음 결제를 준비하는 중…" : ""}</p>
            )
          ) : (
          <TossCheckout
            key={tossKey}
            clientKey={clientKey}
            orderNumber={orderNumber}
            amount={ready.amount}
            orderName={ready.orderName}
            offerEndsAt={ready.offerEndsAt}
            regular={ready.regular}
            startCancelled={startCancelled && tossKey === firstKey.current}
            hideStickyBar
          />
          )}
        </>
      )}
    </PackSheet>,
    document.body
  );
}
