import Link from "next/link";
import { withMemberCoupon } from "@/lib/member-coupon";
import { currentMemberId } from "@/lib/member-auth";
import { attachMemberOrder } from "@/lib/member-store";
import { CONTENT_VIEW_LINE } from "@/lib/content-access-policy";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  RITUAL_PRICE_KRW,
  RITUAL_REGULAR_PRICE_KRW,
  APOLOGY_PRICE_KRW,
  BOOK_COUPON_PRICE_KRW,
  BOOK_UPGRADE_PRICE_KRW,
  BOOK_COUPON_DEADLINE_TEXT,
  BOOK_PRICE_KRW,
  BUNDLE_REGULAR_PRICE_KRW,
  isAllowedPrice,
  priceBadge,
  listPriceKRW,
  PROMO_DEADLINE_TEXT,
  isPromoActive,
  FIRST_OFFER_PRICE_KRW,
  FIRST_OFFER_BUNDLE_PRICE_KRW,
  firstOfferEndsAt,
  isFirstOfferActive,
  offerAnchor,
  isProduct,
  productPrice,
  PRODUCTS,
  regularPriceFor,
  type Product,
} from "@/lib/ritual-types";
import ProductPicker from "@/components/pay/ProductPicker";
import { PAYMENTS_OPEN, BOOK_SALES_OPEN } from "@/lib/payment-availability";
import PayEventPing from "@/components/pay/PayEventPing";
import InAppBrowserNotice from "@/components/pay/InAppBrowserNotice";
import OfferCountdown from "@/components/pay/OfferCountdown";
import TossCheckout from "@/components/pay/TossCheckout";
import LeaveOfferGuard from "@/components/pay/LeaveOfferGuard";
import PaySheet from "@/components/pay/PaySheet";
import { TestPaymentNotice } from "@/components/pay/TestModeNotices";
import { PayIncludes } from "@/components/pay/PayValueBlock";
import SelectedProduct from "@/components/pay/SelectedProduct";
import { logPayEventServer } from "@/lib/pay-events-server";
import UpgradeSelected, { UpgradeUnavailable } from "@/components/pay/UpgradeSelected";
import { upgradeOrderStatus } from "@/lib/book/book-upgrade";
import { UPGRADE_REASON_TEXT } from "@/lib/book/upgrade-rules";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { redeemChatBundle, BUNDLE_COOKIE } from "@/lib/chat/bundle";
import { createPreviewToken } from "@/lib/preview-auth";

/** 주문번호 형식 (개인정보 아님 — URL에 넣을 수 있는 유일한 값) */
const ORDER_NUMBER_RE = /^WH-\d{8}-[A-Z0-9]{5}$/;

function Guard({
  title,
  linkHref,
  linkLabel,
}: {
  title: string;
  linkHref: string;
  linkLabel: string;
}) {
  return (
    <main className="flex min-h-[100svh] flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-xl leading-relaxed text-ivory">{title}</p>
      <Link
        href={linkHref}
        className="mt-8 inline-flex h-13 items-center justify-center rounded-full border border-gold-dim/40 px-8 text-sm text-ivory"
      >
        {linkLabel}
      </Link>
    </main>
  );
}

export default async function CompletePage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; paytest?: string; product?: string; changed?: string; cancelled?: string; sheet?: string }>;
}) {
  const { order, paytest, product: productParam, changed, cancelled, sheet } = await searchParams;
  /* 운영자 실결제 테스트용: 결제가 닫혀 있어도 ?paytest=1 이면 결제창 표시 */
  const paymentsOpen = PAYMENTS_OPEN || paytest === "1";
  /* 책·패키지 판매: 오픈 전에는 운영자 테스트(?paytest=1)에서만 */
  const bookSales = BOOK_SALES_OPEN || paytest === "1";
  const orderNumber =
    typeof order === "string" && ORDER_NUMBER_RE.test(order) ? order : null;

  if (!orderNumber) {
    return (
      <Guard
        title="주문 정보를 찾을 수 없습니다."
        linkHref="/apply"
        linkLabel="신청서 작성하기"
      />
    );
  }

  /* 결제창을 띄우기 전, 서버에서 주문 실존 여부·상태·금액을 확인.
     (query parameter의 order 값만 신뢰하지 않음, 개인정보 컬럼 미조회) */
  let row: {
    payment_amount: number;
    payment_status: string;
    product: string | null;
    message_amount: number | null;
    created_at: string;
    remind_sent_at: string | null;
  } | null = null;
  let lookupFailed = false;
  try {
    const supabase = getSupabaseAdmin();
    const res = await supabase
      .from("ritual_orders")
      .select("payment_amount, payment_status, product, message_amount, created_at, remind_sent_at")
      .eq("order_number", orderNumber)
      .single();
    if (!res.error && res.data) {
      row = res.data;
      /* 11/30 보관함: 로그인한 회원이면 이 주문을 본인 보관함에 담음 */
      const mid = await currentMemberId().catch(() => null);
      if (mid) await attachMemberOrder(mid, orderNumber).catch(() => undefined);
      /* 상품 선택 반영 + 특가·사과 쿠폰 마감(10/4) 이후엔 정가로 맞춤.
         금액은 항상 서버가 상품 규칙으로 정한다. */
      if (row && row.payment_status === "pending" && isAllowedPrice(row.payment_amount)) {
        const current: Product = isProduct(row.product) ? row.product : "message";
        /* 책 쿠폰(26,000원)·추가 구매(27,000원) 주문은 책 전용 — 상품을 바꾸면 쿠폰이 사라지므로 바꾸지 않는다 */
        const couponLocked =
          current === "book" &&
          (row.payment_amount === BOOK_COUPON_PRICE_KRW || row.payment_amount === BOOK_UPGRADE_PRICE_KRW);
        /* 추가 구매 주문은 금액을 다시 계산하지 않는다 — 기한·자격이 안 맞으면 아래에서 이유를 보여 준다(정상가로 조용히 바꾸지 않음) */
        const isUpgradeOrder = current === "book" && row.payment_amount === BOOK_UPGRADE_PRICE_KRW;
        const target: Product =
          bookSales && !couponLocked && isProduct(productParam) ? productParam : current;
        /* 책·패키지에서 메시지로 돌아오면 저장 금액이 책값이므로 메시지 기본가로 계산 */
        const base =
          current !== "message" && target === "message"
            ? row.message_amount ?? RITUAL_PRICE_KRW
            : row.payment_amount;
        const priced = isUpgradeOrder ? row.payment_amount : productPrice(target, base, Date.now(), offerAnchor(row));
        /* 11/30: 카카오 가입 회원 첫 결제 3,000원 쿠폰 (메시지 첫 구매가 12,900 → 9,900원) */
        const want = !isUpgradeOrder && target === "message" ? await withMemberCoupon(orderNumber, priced) : priced;
        if (!isUpgradeOrder && (want !== row.payment_amount || target !== current)) {
          /* 메시지 → 책·패키지로 바꿀 때 원래 메시지 금액(사과 쿠폰 9,900원 등)을 기억해 두었다가
             다시 메시지로 돌아오면 그대로 적용 */
          const patch: Record<string, unknown> = { payment_amount: want, product: target };
          if (current === "message" && target !== "message") patch.message_amount = row.payment_amount;
          const upd = await supabase
            .from("ritual_orders")
            .update(patch)
            .eq("order_number", orderNumber)
            .eq("payment_status", "pending");
          if (!upd.error) {
            row = { ...row, payment_amount: want, product: target };
            if (target !== current) await logPayEventServer(orderNumber, "product_change", target);
          }
        }
      }
    }
    else if (res.error && res.error.code !== "PGRST116") lookupFailed = true;
  } catch {
    lookupFailed = true;
  }

  if (lookupFailed) {
    return (
      <Guard
        title="주문 정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요."
        linkHref={`/apply/complete?order=${encodeURIComponent(orderNumber)}`}
        linkLabel="다시 시도"
      />
    );
  }
  if (!row) {
    return (
      <Guard
        title="주문 정보를 찾을 수 없습니다."
        linkHref="/apply"
        linkLabel="신청서 작성하기"
      />
    );
  }

  /* 카톡 분석 패키지 손님: 재회 분석은 결제 없이 바로 결과 생성으로 (10/31) */
  if (row.payment_status === "pending") {
    const cb = (await cookies()).get(BUNDLE_COOKIE)?.value;
    const to = cb ? await redeemChatBundle(orderNumber, cb) : null;
    if (to) redirect(to);
  }

  /* 11/17 운영자 요청: '주문 확인' 화면은 쓰지 않는다 — 리추얼·패키지 결제 전 주문은
     미리보기 화면으로 보내 그 위에서 결제 시트를 연다 (책 단독·추가 구매·운영자 결제 테스트는 이 화면 유지) */
  if (
    row.payment_status === "pending" &&
    paytest !== "1" &&
    isAllowedPrice(row.payment_amount) &&
    (row.product === "message" || row.product === "bundle" || !row.product)
  ) {
    const pt = createPreviewToken(orderNumber);
    if (pt) {
      const p = row.product === "bundle" ? "bundle" : "message";
      redirect(
        `/apply/preview?order=${encodeURIComponent(orderNumber)}&pt=${encodeURIComponent(pt)}&pay=${p}${cancelled === "1" ? "&cancelled=1" : ""}`
      );
    }
  }

  /* 이미 결제 완료 → 결제창을 다시 띄우지 않음 */
  const alreadyPaid = row.payment_status === "paid";
  /* pending인데 금액이 허용 가격(정상가·사과 쿠폰가)이 아니면 비정상 주문 → 결제 진행 금지 */
  const amountValid = isAllowedPrice(row.payment_amount);
  /* 결제 오류 사과 쿠폰이 적용된 주문 */
  const isApologyCoupon = row.payment_amount === APOLOGY_PRICE_KRW;
  const badge = priceBadge(row.payment_amount);
  const product: Product = isProduct(row.product) ? row.product : "message";
  const messagePrice =
    product === "message"
      ? row.payment_amount
      : productPrice("message", row.message_amount ?? RITUAL_PRICE_KRW, Date.now(), offerAnchor(row));
  /* 첫 구매가 적용 중이면 마감 시각 (메시지 결제일 때만 표시) */
  const anchor = offerAnchor(row);
  const offerOn = !isPromoActive() && isFirstOfferActive(anchor);
  const bundleNowPrice = productPrice("bundle", null, Date.now(), anchor);
  const offerEnd =
    offerOn &&
    ((product === "message" && row.payment_amount === FIRST_OFFER_PRICE_KRW) ||
      (product === "bundle" && row.payment_amount === FIRST_OFFER_BUNDLE_PRICE_KRW))
      ? firstOfferEndsAt(anchor)
      : null;

  /* 책 추가 구매(27,000원) — 결제 전 자격을 주문 DB로 확인 */
  const isUpgrade = product === "book" && row.payment_amount === BOOK_UPGRADE_PRICE_KRW && !alreadyPaid;
  const upgrade = isUpgrade ? await upgradeOrderStatus(orderNumber) : null;

  const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim();
  /* 결제 화면 후기 — 결제가 열려 있고 아직 결제 전일 때만 (실제 구매자·공개 동의 후기만, 없으면 숨김) */

  return (
    <div className="paper min-h-[100svh]">
    <main className="mx-auto flex min-h-[100svh] w-full max-w-[560px] flex-col px-5 pb-36 pt-10">
      {!alreadyPaid && (
        <PayEventPing
          orderNumber={orderNumber}
          event="pay_page_view"
          code={paymentsOpen ? "open" : "closed"}
        />
      )}
      <div className="flex items-center justify-between">
        <Link href={`/apply/preview?order=${encodeURIComponent(orderNumber)}`} className="text-[0.86rem] text-ivory-dim">
          ← 미리보기로
        </Link>
        <p className="font-display text-[0.95rem] text-ivory">
          월하연 <span className="text-gold">月下緣</span>
        </p>
      </div>
      <h1 className="font-display mt-7 text-[1.5rem] font-bold leading-[1.45] text-ivory">주문 확인</h1>
      <p className="mt-1.5 text-[0.9rem] leading-[1.7] text-ivory-dim">
        들려준 사연 그대로, 미리보기 다음 내용부터 이어집니다. 사연을 다시 쓰지 않아요.
      </p>

      {alreadyPaid ? (
        <>
          <p className="mt-9 text-center text-[0.95rem] leading-[2] text-ivory">
            이 주문은 이미 결제가 완료되었습니다.
          </p>
          <p className="mt-3 text-center text-[0.88rem] font-light leading-[2] text-ivory-dim">
            결제 완료 화면이 열려 있다면
            <br />
            그 화면에서 결과 준비가 이어집니다.
            <br />
            결과가 완성되면 입력한 이메일로도 전달됩니다.
          </p>
          <Link
            href="/"
            className="mt-9 inline-flex h-14 w-full items-center justify-center rounded-full border border-gold-dim/40 text-[0.95rem] text-ivory transition-colors hover:border-gold/60"
          >
            홈으로 돌아가기
          </Link>
        </>
      ) : !paymentsOpen ? (
        <>
          <p className="mt-9 text-center text-[0.8rem] text-ivory-dim">
            {isPromoActive() && (
              <span className="line-through opacity-60">
                {RITUAL_REGULAR_PRICE_KRW.toLocaleString()}원
              </span>
            )}
            {isPromoActive() && (
              <span className="ml-2 text-thread">재오픈 기념 특가 · {PROMO_DEADLINE_TEXT}</span>
            )}
          </p>
          <p className="font-display mt-1.5 text-center text-3xl font-semibold text-gold">
            {listPriceKRW().toLocaleString()}
            <span className="ml-1 text-lg text-ivory-dim">원</span>
          </p>
          <div className="mt-8 rounded-2xl border border-gold-dim/30 bg-ink-soft/60 px-6 py-7 text-center">
            <p className="text-[0.68rem] tracking-[0.3em] text-thread/90">
              결제 오픈 준비 중
            </p>
            <p className="mt-4 text-[0.92rem] leading-[2] text-ivory">
              카드·간편결제 심사가
              <br />
              마무리되는 대로 결제가 열려요.
            </p>
            <p className="mt-3 text-[0.82rem] font-light leading-[2] text-ivory-dim">
              열리는 날, 입력하신 이메일로
              <br />
              가장 먼저 알려드릴게요.
              <br />
              지금 신청하신 가격은 그대로 지켜둡니다.
            </p>
          </div>
          <p className="mt-5 text-center text-[0.78rem] leading-[1.9] text-ivory-dim/70">
            들려주신 이야기와 미리보기는 안전하게 보관되어 있어요.
          </p>
          <p className="mt-4 text-center text-[0.68rem] text-ivory-dim/45">
            주문번호 {orderNumber}
          </p>
          <Link
            href="/"
            className="mt-8 inline-flex h-14 w-full items-center justify-center rounded-full border border-gold-dim/40 text-[0.95rem] text-ivory transition-colors hover:border-gold/60"
          >
            홈으로 돌아가기
          </Link>
        </>
      ) : upgrade && !upgrade.ok ? (
        <UpgradeUnavailable reason={UPGRADE_REASON_TEXT[upgrade.reason]} />
      ) : !amountValid ? (
        <p className="mt-10 text-center text-sm leading-[1.9] text-ivory-dim">
          주문 금액 정보에 문제가 있어 결제를 진행할 수 없습니다.
        </p>
      ) : !clientKey ? (
        <p className="mt-10 text-center text-sm leading-[1.9] text-ivory-dim">
          결제 설정이 아직 완료되지 않았습니다.
          <br />
          잠시 후 다시 시도해주세요.
        </p>
      ) : (
        <>
          {isApologyCoupon ? (
            <div className="mt-9 rounded-xl border border-thread/40 bg-thread/10 px-4 py-3 text-center">
              <p className="text-[0.78rem] font-medium text-thread">
                결제 오류 사과 쿠폰 적용
              </p>
              <p className="mt-1 text-[0.72rem] font-light leading-[1.8] text-ivory-dim">
                결제가 원활하지 않아 불편을 드려 죄송해요.
              </p>
            </div>
          ) : null}
          {upgrade && upgrade.ok ? (
            <UpgradeSelected amount={row.payment_amount} endsAt={upgrade.endsAt} />
          ) : product !== "book" ? (
            <>
            <SelectedProduct
              product={product}
              amount={row.payment_amount}
              strike={product === "message" ? badge.strike : row.payment_amount < BUNDLE_REGULAR_PRICE_KRW ? BUNDLE_REGULAR_PRICE_KRW : null}
              badgeLabel={product === "message" ? badge.label || null : row.payment_amount < BUNDLE_REGULAR_PRICE_KRW ? "첫 구매 72시간 가격" : null}
              offerEnd={offerEnd}
              after={regularPriceFor(product)}
              changed={changed === "1"}
            />
            </>
          ) : (
          <>
          {bookSales && !(product === "book" && row.payment_amount === BOOK_COUPON_PRICE_KRW) && (
          <div className="mt-9">
            <p className="mb-3 text-center text-[0.72rem] tracking-[0.25em] text-gold/80">
              받아볼 구성을 골라주세요
            </p>
            <ProductPicker
              orderNumber={orderNumber}
              selected={product}
              messagePrice={messagePrice}
              bundlePrice={bundleNowPrice}
              offerOn={offerOn}
              extraQuery={paytest === "1" ? "&paytest=1" : ""}
            />
          </div>
          )}
          {(product as Product) === "message" && badge.strike !== null && (
            <p className={`${isApologyCoupon ? "mt-5" : "mt-9"} text-center text-[0.8rem] text-ivory-dim`}>
              <span className="line-through opacity-60">
                {badge.strike.toLocaleString()}원
              </span>
              <span className="ml-2 text-thread">{badge.label}</span>
            </p>
          )}
          {(product as Product) !== "message" && (
            <p className="mt-9 text-center text-[0.8rem] text-ivory-dim">
              {PRODUCTS[product].name}
              {product === "book" && row.payment_amount === BOOK_COUPON_PRICE_KRW && (
                <span className="mt-1 block">
                  <span className="line-through opacity-60">{BOOK_PRICE_KRW.toLocaleString()}원</span>
                  <span className="ml-2 text-thread">책 출간 기념 쿠폰 · {BOOK_COUPON_DEADLINE_TEXT}</span>
                </span>
              )}
            </p>
          )}
          <p className={`font-display ${(product as Product) === "message" && badge.strike !== null ? "mt-1.5" : (product as Product) === "message" ? "mt-9" : "mt-1.5"} text-center text-3xl font-semibold text-gold`}>
            {row.payment_amount.toLocaleString()}
            <span className="ml-1 text-lg text-ivory-dim">원</span>
          </p>
          <p className="mt-2 text-center text-xs tracking-wide text-ivory-dim">
            1회 결제 · 정기결제 없음
          </p>
          <p className="mt-1.5 text-center text-xs text-ivory-dim">
            {product === "book"
              ? "PDF 책 다운로드 가능 기간: 결제일로부터 60일"
              : product === "bundle"
              ? `${CONTENT_VIEW_LINE} · PDF 책 다운로드는 60일`
              : CONTENT_VIEW_LINE}
          </p>
          <p className="mt-1.5 text-center text-[0.7rem] text-ivory-dim/80">
            결제 완료 후 결과가 생성됩니다 · 입력하신 사연은 결과를 만드는 데에만 사용됩니다
          </p>

          <PayIncludes product={product} compact={bookSales && !(product === "book" && row.payment_amount === BOOK_COUPON_PRICE_KRW)} />

          </>
          )}
          {/* 11/16 요청: 나가려 할 때 할인 금액 안내 — 첫 구매가가 실제로 적용 중일 때만 */}
          {offerEnd && product !== "book" && regularPriceFor(product) > row.payment_amount && (
            <LeaveOfferGuard
              orderNumber={orderNumber}
              endsAt={offerEnd}
              amount={row.payment_amount}
              regular={regularPriceFor(product)}
            />
          )}
          {/* 11/16 요청: 리추얼·패키지는 [결제하기] → 아래에서 올라오는 결제 시트 (패키지 선택 · 금액 내역 · 결제수단) */}
          {product !== "book" && !upgrade ? (
            <PaySheet
              orderNumber={orderNumber}
              title={PRODUCTS[product].name}
              current={product}
              amount={row.payment_amount}
              regular={regularPriceFor(product)}
              offerEndsAt={offerEnd}
              startOpen={sheet === "1"}
              extraQuery={paytest === "1" ? "&paytest=1" : ""}
              options={
                bookSales
                  ? [
                      {
                        key: "message",
                        name: PRODUCTS.message.name,
                        desc: "사연 읽기 · 월화의 편지 · 나만의 리추얼 · 21일 가이드",
                        price: messagePrice,
                        regular: regularPriceFor("message"),
                      },
                      {
                        key: "bundle",
                        name: `${PRODUCTS.message.name} + PDF 책`,
                        desc: "리추얼 전부 + 내 사연으로 만든 PDF 책 약 120쪽",
                        price: bundleNowPrice,
                        regular: regularPriceFor("bundle"),
                        badge: "추천",
                      },
                    ]
                  : []
              }
            >
              <InAppBrowserNotice orderNumber={orderNumber} />
              <TossCheckout
                clientKey={clientKey}
                orderNumber={orderNumber}
                amount={row.payment_amount}
                orderName={PRODUCTS[product].orderName}
                offerEndsAt={offerEnd}
                regular={regularPriceFor(product)}
                startCancelled={cancelled === "1"}
                hideStickyBar
              />
            </PaySheet>
          ) : (
          <div id="pay-anchor" className="mt-7">
            <InAppBrowserNotice orderNumber={orderNumber} />
            <TossCheckout
              clientKey={clientKey}
              orderNumber={orderNumber}
              amount={row.payment_amount}
              orderName={PRODUCTS[product].orderName}
              offerEndsAt={offerEnd}
              regular={regularPriceFor(product)}
              startCancelled={cancelled === "1"}
            />
          </div>
          )}
          {product === "book" && offerEnd && <OfferCountdown endsAt={offerEnd} after={regularPriceFor(product)} className="mt-3 text-center" />}

          {/* 테스트 결제 단계 전용 — 실결제 전환 시 제거 (TestModeNotices.tsx 참고) */}
          <TestPaymentNotice />

          <p className="mt-6 text-center text-[0.68rem] text-ivory-dim/45">
            주문번호 {orderNumber}
          </p>

          <Link
            href="/"
            className="mt-8 text-center text-xs text-ivory-dim/60 underline underline-offset-4"
          >
            나중에 결제하기 (홈으로)
          </Link>
        </>
      )}
    </main>
    </div>
  );
}
