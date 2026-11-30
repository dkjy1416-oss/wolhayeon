"use client";

/**
 * 결제 전 무료 미리보기 화면 (읽기 몰입판).
 * 흐름: 읽는 중(loop 영상) → 같은 화면에서 fade 전환 → 개인화 preview → 처음으로 가격 노출.
 * - 개인화 preview가 ready일 때만 미리보기+결제 CTA 표시.
 *   실패 시에는 loop 영상 + "다시 읽어보기"만 (결제 버튼 절대 없음).
 * - 특정 시간 약속 / 가짜 진행률 / 가짜 단계 없음.
 * - 일시적 생성 실패(failed)는 짧게 자동 재시도 후에만 실패 화면으로.
 */
import BrandLogo from "@/components/BrandLogo";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  getOrCreateSubmissionId,
  loadApplication,
} from "@/lib/ritual-storage";
import {
  RITUAL_PRICE_KRW,
  isAllowedPrice,
  listPriceKRW,
  priceBadge,
  PROMO_DEADLINE_TEXT,
  isPromoActive,
  BOOK_PRICE_KRW,
  BUNDLE_REGULAR_PRICE_KRW,
  bundlePrice,
  FIRST_OFFER_BUNDLE_PRICE_KRW,
  regularPriceFor,
  optionLabel,
  RELATIONSHIP_DURATION_OPTIONS,
  BREAKUP_ELAPSED_OPTIONS,
  LAST_CONVERSATION_OPTIONS,
  CONTACT_STATUS_OPTIONS,
  PARTNER_NEW_RELATIONSHIP_OPTIONS,
  PRODUCTS,
} from "@/lib/ritual-types";
import DevPaymentNotice from "@/components/apply/DevPaymentNotice";
import { PAYMENTS_OPEN, BOOK_SALES_OPEN } from "@/lib/payment-availability";
import PreviewWaiting from "@/components/apply/PreviewWaiting";
import ShareStoryCard from "@/components/apply/ShareStoryCard";
import OfferCountdown from "@/components/pay/OfferCountdown";
import RollingCount from "@/components/home3/RollingCount";
import ResultExampleCard from "@/components/apply/ResultExampleCard";
import { TalkMedia, TalkThread, cutHalf } from "@/components/apply/WolhwaTalk";
import PreviewExtras from "@/components/apply/PreviewExtras";
import { DELIVERY_TIME_TEXT, DELIVERY_DELAY_TEXT, HOW_IT_WORKS } from "@/lib/service-facts";
import { rememberOrder } from "@/components/book/ResumeOrder";
import { logPayEvent } from "@/lib/pay-events";
import PreviewPaySheet from "@/components/pay/PreviewPaySheet";
import SignalPanel from "@/components/apply/SignalPanel";
import { ritualSignals, type RitualSignals } from "@/lib/ritual-signals";
import ResultCaptures from "@/components/apply/ResultCaptures";
import Totals from "@/components/home3/Totals";
import type { SiteTotals } from "@/lib/site-totals";
import { loadWant, type WantProduct } from "@/lib/purchase-intent";
import { trackEvent } from "@/lib/analytics";
import { pickSituationGuides, type GuidePick } from "@/lib/situation-guide";
import { CONTENT_VIEW_DAYS } from "@/lib/content-access-policy";
import { REFUND_WINDOW_DAYS } from "@/lib/refund-policy";
import { px } from "@/lib/meta-pixel";
import {
  NOW_STANCE_LABELS,
} from "@/lib/preview-display";

interface Preview {
  intro_lines: string[];
  preview_letter_excerpt: string[];
  relationship_state: { label: string; text: string };
  partner_reading: { modes: string[]; text: string };
  cautions: { action: string; why: string }[];
  now_plan: {
    stance: "wait" | "light_contact" | "hold_boundary";
    period: string;
    why: string;
    watch: string[];
    decide_rule: string;
  };
  love100?: string[];
  cta_lead_text?: string;
  /* v5 — 판정 카드 · 판단 근거 · 감정 연결 (구버전 저장본엔 없음 → 화면에서 대체) */
  verdict?: { risk: string; need: string };
  reasons?: string[];
  bridge?: string[];
}

/* 상황 구분: 서버(신청 내용 + 무료 결과)가 정해서 코드만 보낸다 */
const SHOW_DUP_REVIEWS = false;
const SHOW_DUP_EXAMPLES = false;
type Situation = "boundary" | "lover" | "light" | "wait";
type Stance = Preview["now_plan"]["stance"];

/** 판정 카드 '지금 연락' — 무료에서는 방향까지만 (기간·날짜는 전체 결과에서) */
const CONTACT_VERDICT: Record<Stance, string> = {
  /* 11/18 운영자 요청: '멈춤'이 아니라 '조건부 진행' (위험 사연은 hold_boundary/boundary로 따로 처리) */
  wait: "조건이 맞을 때 한 번, 짧게",
  light_contact: "짧고 가볍게는 괜찮아요",
  hold_boundary: "지금은 거리를 지켜요",
};
const NEED_DEFAULT: Record<Stance, string> = {
  wait: "상대의 피로부터 낮추기",
  light_contact: "가볍게 답할 수 있는 거리",
  hold_boundary: "거리 존중하며 내 하루 지키기",
};

/** 11/3 — 신청서 '가장 알고 싶은 것' → 미리보기 맨 위 질문 + 전체 결과에서 이어서 답하는 질문 (전체 결과에 실제 들어 있는 범위만) */
const ASKED: Record<string, { q: string; next: string[] }> = {
  reunion: { q: "다시 가까워지려면 지금 무엇부터 해야 할까요?", next: ["다시 이어지려면 무엇이 먼저 달라져야 할까?", "연락한다면 언제, 어떤 첫 문장으로?", "답이 짧거나 없으면 그다음엔?"] },
  natural_contact: { q: "다시 자연스럽게 연락해도 될까요?", next: ["나에게 맞는 연락 시점은 언제일까?", "부담 없이 보낼 첫 문장은?", "답장이 오면 / 안 오면 다음 행동은?"] },
  slow_recovery: { q: "천천히 회복하려면 어떤 순서가 좋을까요?", next: ["지금 관계에서 가장 먼저 풀어야 할 것은?", "첫날·7일·21일 동안 지킬 순서는?", "다시 같은 이유로 멀어지지 않으려면?"] },
  understand_my_heart: { q: "앞으로 어떻게 해야 할까요?", next: ["내가 붙잡고 있는 건 그 사람일까, 그때의 나일까?", "이 마음을 망치지 않는 행동 순서는?", "21일 동안 내 마음을 정리하는 리추얼은?"] },
  let_go: { q: "이 마음을 어떻게 정리하면 좋을까요?", next: ["미련이 계속 남는 진짜 이유는?", "정리하는 21일 동안의 순서는?", "흔들리는 날 대신 할 행동은?"] },
  apology: { q: "사과를 전해도 괜찮은 때일까요?", next: ["사과가 닿으려면 언제, 어떻게?", "사과 문장 예시와 피해야 할 표현은?", "답이 없을 때 지킬 선은?"] },
  find_direction: { q: "앞으로 어떻게 해야 할까요?", next: ["지금 관계가 반복하는 흐름은?", "오늘부터 21일 동안 할 일의 순서는?", "연락할지 기다릴지 판단하는 기준은?"] },
  not_sure: { q: "앞으로 어떻게 해야 할까요?", next: ["두 사람 사이에 지금 남아 있는 것은?", "가장 먼저 확인해야 할 한 가지는?", "오늘부터 21일 동안의 순서는?"] },
};

/** 11/18 운영자 요청 4: 가격 바로 위에 '받는 것' 3줄 · 버튼 문구 (전체 결과에 실제 들어 있는 범위만) */
const RECEIVE: Record<Situation, { lines: [string, string, string]; label: string; short: string; sheet: string }> = {
  wait: {
    lines: ["연락을 검토할 조건과 접근 방식", "보낼 수 있는 첫 문장 초안 (내 사연 기준)", "답장이 왔을 때 / 단답·무응답일 때 다음 행동"],
    label: "내 사연으로 쓴 첫 문장 3개 보기",
    short: "내 첫 문장·연락 시점 보기",
    sheet: "내 첫 문장과 연락 시점 받기",
  },
  light: {
    lines: ["연락을 검토할 조건과 접근 방식", "보낼 수 있는 첫 문장 초안 (내 사연 기준)", "답장이 왔을 때 / 단답·무응답일 때 다음 행동"],
    label: "내 사연으로 쓴 첫 문장 3개 보기",
    short: "내 첫 문장·연락 시점 보기",
    sheet: "내 첫 문장과 연락 시점 받기",
  },
  lover: {
    lines: ["이야기를 다시 꺼낼 시점과 조건", "비난 없이 꺼내는 첫마디 (내 사연 기준)", "상대가 답할 때 / 피할 때 다음 말"],
    label: "내 사연으로 쓴 첫마디 3개 보기",
    short: "내 첫마디·꺼낼 시점 보기",
    sheet: "내 첫마디와 꺼낼 시점 받기",
  },
  boundary: {
    lines: ["내가 지킬 거리와 경계의 기준", "연락하고 싶어질 때 바로 할 행동", "24시간·7일·21일 회복 행동계획"],
    label: "내 경계와 회복 행동계획 보기",
    short: "경계·회복 계획 보기",
    sheet: "내 경계와 회복 행동계획 받기",
  },
};

/** 구버전 저장본: 긴 행동 문장을 카드용으로 짧게 */
function shortAction(text: string): string {
  const t = text.replace(/[“”"']/g, "").trim();
  return t.length <= 16 ? t : `${t.slice(0, 15).trim()}…`;
}

/** 잠금 영역·비교표·하단 문구 — 실제 전체 결과에 들어 있는 것만 적는다 (UI 고정, AI가 약속을 늘리지 못하게).
 *  ph는 흐림 처리용 자리표시 문장(실제 결과 아님 — 유출 불가). */
type LockCopy = {
  title: string;
  desc: string;
  items: Array<{ t: string; ph: string }>;
  compare: Array<[string, boolean]>;
  recap: [string, string];
  bottomCta: string;
  bridge: string[];
};
const CONTACT_LOCK: LockCopy = {
  title: "그렇다면 언제 연락해야 할까요?",
  desc: "지금부터는 관계를 다시 움직일 실제 행동이 필요해요.",
  items: [
    { t: "나에게 맞는 연락 시점", ph: "이 조건이 채워진 다음, 그때 한 번 짧고 가볍게" },
    { t: "첫 연락 실제 문장", ph: "잘 지내? 갑자기 생각나서 연락했어 부담 갖지 말고" },
    { t: "상대가 답장했을 때 다음 답장", ph: "반가운 답이 오면 이렇게 이어서 한 번만" },
    { t: "단답·읽씹·무응답일 때 대응", ph: "답이 짧거나 없을 때는 여기서 멈추고 기다리기" },
    { t: "24시간·7일·21일 행동 플랜", ph: "첫날 할 일과 일주일 동안 지킬 것, 셋째 주의 기준" },
  ],
  compare: [
    ["관계 상태 분석", true],
    ["상대 감정 분석", true],
    ["연락 타이밍", true],
    ["실제 메시지 문장", true],
    ["21일 행동 플랜", true],
    ["개인 맞춤 PDF 책", false],
    ["PDF로 내려받아 보관", false],
  ],
  recap: ["이미 지금 해야 할 행동은 어느 정도 보였어요.", "이제 필요한 건 타이밍과 실제 문장입니다."],
  bottomCta: "내 연락 타이밍과 메시지 보기",
  bridge: [
    "지금 아무것도 하지 않는 것이 가장 답답할 수 있어요.",
    "하지만 관계가 다시 움직이려면, 연락보다 먼저 상대가 느끼는 감정의 압박을 낮추는 시간이 필요해요.",
    "문제는 기다릴지 말지가 아니라, 얼마나 기다리고 어떤 말로 다시 시작하느냐예요.",
  ],
};
const LOCK_COPY: Record<Situation, LockCopy> = {
  wait: CONTACT_LOCK,
  light: CONTACT_LOCK,
  lover: {
    ...CONTACT_LOCK,
    title: "그렇다면 언제, 어떻게 다시 이야기를 꺼내야 할까요?",
    desc: "지금부터는 같은 싸움을 반복하지 않을 실제 행동이 필요해요.",
    items: [
      { t: "이야기를 다시 꺼낼 시점", ph: "감정이 가라앉은 다음, 이 조건일 때 한 번" },
      { t: "비난 없이 꺼내는 첫마디 문장", ph: "그때 내가 서운했던 건 네가 아니라 그 순간이었어" },
      { t: "상대가 답했을 때 다음 말", ph: "이렇게 답이 오면 이어서 이 말까지만" },
      { t: "단답·회피할 때 대응", ph: "짧게 넘기려 할 때는 여기서 멈추고" },
      { t: "24시간·7일·21일 행동 플랜", ph: "첫날 할 일과 일주일 동안 지킬 것, 셋째 주의 기준" },
    ],
    compare: [
      ["관계 상태 분석", true],
      ["상대 감정 분석", true],
      ["대화를 꺼낼 타이밍", true],
      ["실제 대화 문장", true],
      ["21일 행동 플랜", true],
      ["개인 맞춤 PDF 책", false],
      ["PDF로 내려받아 보관", false],
    ],
    recap: ["이미 지금 하지 말아야 할 것은 보였어요.", "이제 필요한 건 꺼낼 타이밍과 실제 문장입니다."],
    bottomCta: "내 대화 타이밍과 문장 보기",
    bridge: [
      "지금 아무 말도 하지 않는 게 가장 답답할 수 있어요.",
      "하지만 대화가 다시 열리려면, 서운함을 설명하기보다 상대가 느끼는 부담을 먼저 낮추는 시간이 필요해요.",
      "문제는 말할지 말지가 아니라, 언제 어떤 말로 다시 이야기를 꺼내느냐예요.",
    ],
  },
  boundary: {
    title: "그렇다면 지금, 무엇을 해야 할까요?",
    desc: "지금부터는 거리를 지키면서 내 하루를 붙잡는 실제 행동이 필요해요.",
    items: [
      { t: "내가 지킬 거리의 기준", ph: "상대가 먼저 거리를 풀기 전까지 이 선은 넘지 않기" },
      { t: "연락하고 싶어질 때 바로 할 행동", ph: "보내기 전에 이것부터 하고 그래도 남으면" },
      { t: "상대 소식을 접했을 때 대처", ph: "SNS나 지인을 통해 소식을 들었을 때는" },
      { t: "흔들리는 밤에 꺼내 볼 문장", ph: "오늘 하루를 지킨 나에게 먼저 건네는 말" },
      { t: "24시간·7일·21일 행동 플랜", ph: "첫날 할 일과 일주일 동안 지킬 것, 셋째 주의 기준" },
    ],
    compare: [
      ["관계 상태 분석", true],
      ["상대 반응 해석", true],
      ["거리를 지키는 기준", true],
      ["흔들릴 때 대처", true],
      ["21일 행동 플랜", true],
      ["개인 맞춤 PDF 책", false],
      ["PDF로 내려받아 보관", false],
    ],
    recap: ["이미 지금 하지 말아야 할 것은 보였어요.", "이제 필요한 건 흔들릴 때 붙잡을 기준입니다."],
    bottomCta: "내 다음 행동 플랜 보기",
    bridge: [
      "아무것도 하지 않는 지금이 가장 답답할 수 있어요.",
      "하지만 지금은 거리를 좁히는 것보다, 내 하루가 흔들리지 않는 게 먼저예요.",
      "문제는 기다릴지 말지가 아니라, 얼마나 거리를 지키고 흔들릴 때 무엇을 하느냐예요.",
    ],
  },
};

/** 전체 분석의 역할 (무료와 구분) · 주 구매 버튼 문구 — 실제 결과 part_06 범위 안에서만 (10/12 개발지시서 3·5) */
const ROLE_PAID: Record<Situation, string> = {
  wait: "내 상황에 맞는 연락 기준 · 메시지 초안 · 반응별 대응까지",
  light: "내 상황에 맞는 연락 기준 · 메시지 초안 · 반응별 대응까지",
  lover: "다시 이야기할 기준 · 첫마디 초안 · 반응별 대응까지",
  boundary: "내가 지킬 거리 기준 · 흔들릴 때 행동 · 상황별 대응까지",
};

/** 결제 직전 FAQ — 실제 운영 기준과 일치하는 고정 문구 */
/* 11/4: 가격을 보고도 결제 버튼을 안 누르는 손님(최근 7일 94%)이 '왜' 그런지 — 한 번 탭으로만 묻는다 (주문당 1회, 개인정보 없음) */
const HESITATE_REASONS: Array<{ k: string; label: string; after: string }> = [
  { k: "price", label: "가격이 조금 부담돼요", after: `결과를 열어보기 전이면 ${REFUND_WINDOW_DAYS}일 안에 전액 환불돼요. 부담 없이 천천히 정해도 괜찮아요.` },
  { k: "trust", label: "정말 도움이 될지 확신이 안 서요", after: "전체 결과에는 연락 기준·보낼 문장·마음 정리가 들어가요. 위 '결과 예시'에서 실제 구성을 다시 볼 수 있어요." },
  { k: "enough", label: "무료 미리보기로 충분했어요", after: "알려주셔서 고마워요. 미리보기의 '지금 연락' 판단만 지켜도 가장 위험한 행동은 피할 수 있어요." },
  { k: "later", label: "지금은 더 생각해보고 싶어요", after: "이 화면은 이 기기에서 다시 열 수 있고, 결과 링크는 이메일로도 가요. 마음이 정해지면 그때 열어도 돼요." },
  { k: "pay", label: "결제 방법이나 절차가 불편해요", after: "알려주셔서 고마워요. 카드·간편결제 모두 되고, 인스타 안에서 막히면 '외부 브라우저로 열기'를 눌러 주세요." },
  { k: "other", label: "다른 이유예요", after: "알려주셔서 고마워요. 더 나은 미리보기를 만드는 데 참고할게요." },
];

/* ---------- 11/19 지시문 v2-2: 월화가 읽어 주는 4컷 카드 ----------
   그림은 고정 컷 3종 재사용(생성 비용 0) · 글자만 바뀜 · 첫 장만 즉시, 나머지 lazy · 글자는 이미지보다 먼저 보임 */
type ReadCard = { img: string | null; text: string; tag: string; cta?: string };
function ReadingCards({ cards, onFirstLine }: { cards: ReadCard[]; onFirstLine: () => void }) {
  return (
    <div className="mt-5">
      <div className="-mx-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-2 [scrollbar-width:none]" aria-label="월화가 읽어 주는 내 사연">
        {cards.map((c, i) => (
          <div
            key={i}
            className="relative aspect-[3/4] w-[78%] max-w-[300px] shrink-0 snap-center overflow-hidden rounded-2xl border border-gold-dim bg-[#1a1416]"
          >
            {c.img && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={c.img} alt="" aria-hidden loading={i === 0 ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover object-[50%_25%]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/0" />
            <div className="absolute inset-x-0 bottom-0 px-4 pb-4">
              <p className="text-[0.72rem] font-semibold tracking-[0.08em] text-[#e9c97a]">{i + 1}/{cards.length} · {c.tag}</p>
              {c.cta !== undefined ? (
                <>
                  <div className="mt-2 rounded-2xl rounded-bl-sm bg-white/95 px-3.5 py-3">
                    <p aria-hidden className="select-none text-[1.05rem] leading-[1.55] text-[#2b2326] blur-[5px]">
                      요즘 날이 많이 차가워졌더라. 문득 생각나서 짧게 남겨
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onFirstLine}
                    className="mt-3 w-full rounded-full bg-gradient-to-b from-[#9b2c48] to-[#6e1a31] px-3 py-2.5 text-[0.86rem] font-semibold text-white"
                  >
                    {c.cta}
                  </button>
                </>
              ) : (
                <p className="mt-1.5 break-keep text-[1.125rem] font-semibold leading-[1.55] text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.6)]">{c.text}</p>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[0.7rem] text-ivory-dim">옆으로 넘겨 보세요 · AI가 사연을 바탕으로 정리한 내용이에요</p>
    </div>
  );
}

function HesitateCard({ orderNumber }: { orderNumber: string }) {
  const key = `wolhayeon_hesitate_${orderNumber}`;
  const [picked, setPicked] = useState<string | null>(null);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      const v = sessionStorage.getItem(key);
      if (v) setPicked(v);
    } catch {
      /* noop */
    }
    setHidden(false);
  }, [key]);
  if (hidden) return null;
  const done = picked ? HESITATE_REASONS.find((r) => r.k === picked) : null;
  const pick = (k: string) => {
    setPicked(k);
    try {
      sessionStorage.setItem(key, k);
    } catch {
      /* noop */
    }
    logPayEvent(orderNumber, "preview_hesitate", k);
  };
  return (
    <div className="mt-4 rounded-xl border border-gold-dim/20 bg-ink/40 px-4 py-3.5">
      {done ? (
        <>
          <p className="text-[0.74rem] font-semibold text-gold/80">고마워요</p>
          <p className="mt-1 text-[0.78rem] leading-[1.8] text-ivory-dim">{done.after}</p>
        </>
      ) : (
        <>
          <p className="text-[0.8rem] font-medium text-ivory">아직 망설여진다면, 이유 하나만 알려주시겠어요?</p>
          <p className="mt-0.5 text-[0.7rem] text-ivory-dim">탭 한 번이면 돼요 · 답해도 결제로 넘어가지 않아요</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {HESITATE_REASONS.map((r) => (
              <button
                key={r.k}
                type="button"
                onClick={() => pick(r.k)}
                className="rounded-full border border-gold-dim/30 bg-ink-soft px-3 py-1.5 text-[0.74rem] text-ivory active:bg-burgundy/30"
              >
                {r.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const FAQ = [
  {
    q: "결과가 모두 똑같은가요?",
    a: "아닙니다. 입력한 관계 상태, 마지막 연락, 상대 반응 등을 기준으로 결과 내용이 달라집니다.",
  },
  {
    q: "언제 결과를 볼 수 있나요?",
    a: "결제 후 결과 생성이 완료되면 바로 확인할 수 있어요. 보통 1~3분이면 완성되고, 링크를 이메일로도 보내 드려요. 늦어지면 결과 화면과 메일 링크에서 진행 상태를 확인할 수 있어요.",
  },
  {
    q: "다시 볼 수 있나요?",
    a: `결과는 결제일로부터 ${CONTENT_VIEW_DAYS}일 동안 같은 링크로 다시 확인할 수 있어요. 월화 패키지의 PDF 책은 결제일로부터 60일 안에 내려받으면 계속 보관할 수 있어요.`,
  },
  {
    q: "결과가 늦어지거나 만들어지지 않으면요?",
    a: "결과 화면과 메일 링크에서 진행 상태를 볼 수 있어요. 오래 걸리면 결과 화면의 고객센터로 알려 주세요. 시스템 오류로 결과가 끝내 제공되지 못하면, 열람 전이라면 기간과 무관하게 전액 환불돼요.",
  },
  {
    q: "환불은 어떻게 되나요?",
    a: `전체 결과를 아직 열어보지 않았다면 결제일로부터 ${REFUND_WINDOW_DAYS}일 안에 전액 환불돼요. 결과를 열어본 뒤에는 맞춤 제작 디지털 콘텐츠라 단순 변심 환불이 제한돼요. 자세한 기준은 환불정책 페이지에 있어요.`,
  },
];

/** 첫 문장만 (마침표·물음표·느낌표 기준, 너무 짧거나 없으면 전체) */
function firstSentence(text: string): string {
  const t = (text ?? "").trim();
  const m = t.match(/^(.{12,}?[.!?。])(\s|$)/);
  return m ? m[1] : t;
}

/** full-bleed 몰입형 루프 배경 — 플레이어/카드처럼 보이지 않게.
 *  상하단은 ink로 녹아들고, 텍스트 가독성용 하단 오버레이 포함 */
function FullBleedReading({
  src,
  poster,
  minH = "min-h-[88svh]",
  children,
}: {
  src: string | null;
  poster: string | null;
  minH?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`relative ${minH} overflow-hidden`}>
      <div className="absolute inset-0" aria-hidden>
        {src ? (
          <video
            className="h-full w-full object-cover object-[50%_26%]"
            src={src}
            poster={poster ?? undefined}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
          />
        ) : poster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-gradient-to-b from-[#141019] via-ink-soft to-ink" />
        )}
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-ink via-ink/55 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-ink via-ink/85 to-transparent" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(13,13,15,0.5)_100%)]" />
      </div>
      <div className={`relative flex ${minH} flex-col justify-end px-6 pb-12`}>
        {children}
      </div>
    </section>
  );
}

export default function PreviewExperience({
  orderNumber,
  previewToken,
  continueToken,
  readingVideo,
  readingPoster,
  customers = 0,
  totals = null,
}: {
  orderNumber: string;
  previewToken: string | null;
  continueToken: string | null;
  readingVideo: string | null;
  readingPoster: string | null;
  customers?: number;
  totals?: SiteTotals | null;
}) {
  const [phase, setPhase] = useState<"loading" | "ready" | "delayed" | "expired">(
    "loading"
  );
  const [preview, setPreview] = useState<Preview | null>(null);
  const [name, setName] = useState<string>("");
  /* 주문별 결제 금액 — 사과 쿠폰 적용 주문이면 쿠폰가 */
  const [price, setPrice] = useState<number>(() => listPriceKRW());
  /* 11/20 메타 픽셀: 미리보기 열람 (주문당 1번) */
  useEffect(() => {
    if (!preview || !orderNumber) return;
    px("ViewContent", { content_ids: [orderNumber], content_type: "product", value: price, currency: "KRW" }, { id: `${orderNumber}_ViewContent`, once: `${orderNumber}_ViewContent` });
  }, [preview, orderNumber, price]);
  const [situation, setSituation] = useState<Situation | null>(null);
  /* 11/30 A-1~6: 지수·신호등·시점·궁합·첫 문장 */
  const [signals, setSignals] = useState<RitualSignals | null>(null);
  /* 첫 구매가 마감 시각 (신청 후 72시간 · 서버가 정함) */
  const [offerEndsAt, setOfferEndsAt] = useState<number | null>(null);
  const [showLoading, setShowLoading] = useState(false);
  const [slowNote, setSlowNote] = useState(false); // 15초 이상 걸릴 때 안심 문구
  const tries = useRef(0); // pending 폴링 횟수
  const genFails = useRef(0); // 생성 실패(failed) 자동 재시도 횟수
  const fallbackRetries = useRef(0); // 템플릿 폴백 수신 시 AI 재시도 횟수
  const started = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* 내 사연에서 반영한 사실 (10/16 지시문 6) — 이 기기의 신청 데이터 중 선택 항목 라벨만 (자유 입력 원문은 쓰지 않음) */
  const [facts, setFacts] = useState<string[]>([]);
  const [, setGuides] = useState<GuidePick[]>([]);
  /* 11/3 — 신청서의 '가장 알고 싶은 것'을 미리보기 맨 위 질문으로 (경쟁사 학습: 상품=손님의 질문) */
  const [wish, setWish] = useState<string>("");
  /* 11/20 지시문 v3: 위협·강압 등 안전 우려(서버 판정) — 안전 중심 문구로 전환 */
  const [safety, setSafety] = useState(false);
  /* 11/3 — 결제 버튼 옆 실제 숫자·후기 */
  const [proof, setProof] = useState<{ paid: number; reviews: { rating: number; body: string; name: string; month: string; incentive: boolean }[] } | null>(null);
  useEffect(() => {
    fetch("/api/stats/proof")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setProof(j))
      .catch(() => {});
  }, []);
  useEffect(() => {
    /* 같은 브라우저 세션의 신청 데이터에서 표시용 이름·선택 항목만 */
    try {
      const a = loadApplication();
      setName(a.applicant_name?.trim() ?? "");
      const f: string[] = [];
      const dur = optionLabel(RELATIONSHIP_DURATION_OPTIONS, a.relationship_duration || null);
      const el = optionLabel(BREAKUP_ELAPSED_OPTIONS, a.breakup_elapsed || null);
      if (dur || el) f.push([dur && `함께한 기간 ${dur}`, el && `헤어진 지 ${el}`].filter(Boolean).join(" · "));
      const lc = optionLabel(LAST_CONVERSATION_OPTIONS, a.last_conversation || null);
      if (lc) f.push(`마지막 대화 · ${lc}`);
      const cs = optionLabel(CONTACT_STATUS_OPTIONS, a.contact_status || null);
      if (cs) f.push(`지금 연락 상태 · ${cs}`);
      const nr = optionLabel(PARTNER_NEW_RELATIONSHIP_OPTIONS, a.partner_new_relationship || null);
      if (nr && f.length < 3) f.push(`상대의 새 사람 · ${nr}`);
      setFacts(f.filter(Boolean).slice(0, 3));
      setGuides(pickSituationGuides(a));
      setWish(a.main_wish || "");
    } catch {
      /* 이름 없이 진행 */
    }
  }, []);

  const scheduleRetry = (delayMs: number) => {
    if (retryTimer.current) clearTimeout(retryTimer.current);
    retryTimer.current = setTimeout(() => {
      retryTimer.current = null;
      fetchPreview();
    }, delayMs);
  };

  const fetchPreview = async () => {
    tries.current += 1;
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/rituals/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber,
          submissionId: getOrCreateSubmissionId(),
          previewToken,
          continueToken,
        }),
      });
      const json = await res.json().catch(() => null);
      if (json?.status === "ready" && json.preview) {
        /* 템플릿 폴백(generated === false)이면 화면에 바로 보여주지 않고
           읽는 화면을 유지한 채 AI 생성을 한 번 더 기다린다.
           - 폴백은 서버에 저장되지 않으므로 재요청 시 AI를 다시 시도한다.
           - 한 번 더 실패하면 그때는 폴백이라도 보여준다 (화면이 비면 안 됨). */
        /* 첫 시도가 오래 걸렸으면(AI가 느린 상황) 손님을 또 기다리게 하지 않고 바로 보여준다 */
        if (json.generated === false && fallbackRetries.current < 1 && Date.now() - startedAt < 20_000) {
          fallbackRetries.current += 1;
          scheduleRetry(1500);
          return;
        }
        if (typeof json.applicantName === "string" && json.applicantName.trim()) {
          setName(json.applicantName.trim());
        }
        if (isAllowedPrice(json.paymentAmount)) setPrice(json.paymentAmount);
        /* 11/18: 질문은 서버에 저장된 신청서 기준 (다른 기기·브라우저에서 열어도 같은 질문) */
        if (typeof json.mainWish === "string" && json.mainWish) setWish(json.mainWish);
        setSafety(json.safety === true);
        if (typeof json.situation === "string" && json.situation in LOCK_COPY)
          setSituation(json.situation as Situation);
        setOfferEndsAt(typeof json.offerEndsAt === "number" ? json.offerEndsAt : null);
        if (json.signals && typeof json.signals.index === "number") setSignals(json.signals as RitualSignals);
        setPreview(json.preview as Preview);
        setPhase("ready");
        try {
          const key = `wh_ev_preview_${orderNumber}`;
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, "1");
            trackEvent("preview_view", { order: orderNumber });
          }
        } catch {
          /* storage 사용 불가 시 중복보다 이벤트 누락을 선택 */
        }
        return;
      }
      if (json?.status === "pending") {
        if (tries.current < 14) {
          scheduleRetry(2500);
          return;
        }
        /* 안내 화면으로 바뀌어도 자동 폴링을 계속한다.
           stale claim(70초)을 넘길 수 있도록 여유를 둔다. */
        if (tries.current < 32) {
          setPhase("delayed");
          scheduleRetry(2500);
          return;
        }
        setPhase("delayed");
        return;
      }

      /* 링크(접근 토큰)가 만료된 경우 — 재시도해도 소용없으니 바로 안내 화면으로 */
      if (res.status === 404 || json?.error === "not_found") {
        setPhase("expired");
        return;
      }

      const transientFailure =
        json?.status === "failed" ||
        json?.error === "failed" ||
        json?.status === "server_error" ||
        json?.error === "server_error" ||
        [500, 502, 503, 504].includes(res.status);

      if (transientFailure && genFails.current < 2) {
        genFails.current += 1;
        scheduleRetry(3000);
        return;
      }
      setPhase("delayed");
    } catch {
      if (tries.current < 4) {
        scheduleRetry(2500);
      } else {
        setPhase("delayed");
        if (tries.current < 32) scheduleRetry(2500);
      }
    }
  };

  useEffect(() => {
    if (started.current) return; // StrictMode/재마운트 중복 호출 방지
    started.current = true;

    /* 직전 확인 화면에서 주문 저장과 동시에 만들어 둔 preview가 있으면
       두 번째 네트워크 왕복 없이 바로 공개한다. */
    try {
      const key = `wolhayeon_preview_prefetch:${orderNumber}`;
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const cached = JSON.parse(raw);
        if (
          cached?.preview &&
          Array.isArray(cached.preview.intro_lines) &&
          cached.preview.intro_lines.length === 3 &&
          Array.isArray(cached.preview.preview_letter_excerpt) &&
          Array.isArray(cached.preview.cautions) &&
          !!cached.preview.now_plan &&
          !!cached.preview.relationship_state
        ) {
          if (
            typeof cached.applicantName === "string" &&
            cached.applicantName.trim()
          ) {
            setName(cached.applicantName.trim());
          }
          setPreview(cached.preview as Preview);
          /* 11/30: 캐시로 바로 열 때도 판단 카드 — 같은 계산을 이 기기의 신청 내용으로 */
          try {
            const app = loadApplication();
            const risky = (app.safety_concerns ?? []).some((v: string) => ["physical_violence", "threats", "unwanted_contact", "obsession_control", "monitoring", "boundary_disrespect"].includes(v));
            if (!risky) setSignals(ritualSignals(app, false, orderNumber));
          } catch {
            /* 판단 카드 없이 진행 */
          }
          setPhase("ready");
          sessionStorage.removeItem(key);
          return;
        }
      }
    } catch {
      /* cache가 없거나 손상되면 기존 서버 조회로 안전하게 fallback */
    }

    fetchPreview();

    /* 정상적인 빠른 응답에서는 로딩 문구 자체가 보이지 않게 하고,
       350ms 이상 걸릴 때만 영상 로딩 화면을 표시한다. */
    const loadingTimer = setTimeout(() => setShowLoading(true), 350);
    /* AI 생성이 길어지는 경우(사연이 길수록) 15초부터 안심 문구 추가 */
    const slowTimer = setTimeout(() => setSlowNote(true), 15_000);

    return () => {
      clearTimeout(loadingTimer);
      clearTimeout(slowTimer);
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderNumber]);

  /* 하단 고정 결제 버튼 — 02번 카드를 지나고, 본문 결제 버튼이 안 보일 때만 */
  const [showSticky, setShowSticky] = useState(false);
  /* 책 소개 페이지에서 책·패키지를 고르고 온 손님 → 그 상품으로 결제 이어가기 */
  const [want, setWant] = useState<WantProduct | null>(null);
  useEffect(() => {
    if (!BOOK_SALES_OPEN) return;
    const w = loadWant();
    if (w) {
      setWant(w);
    }
  }, []);
  /* 미리보기까지 마친 주문을 이 기기에 기억 → /book·홈에서 다시 와도 사연 그대로 결제 */
  useEffect(() => {
    if (phase === "ready") rememberOrder(orderNumber, name, preview ? firstSentence(preview.relationship_state?.text ?? "") : "");
  }, [phase, orderNumber, name, preview]);
  /* 11/17: [결제하기] → 이 화면 위로 결제 시트 (주문 확인 화면 없음) */
  const [pay, setPay] = useState<{ open: boolean; product: "message" | "bundle"; cancelled: boolean }>({
    open: false,
    product: "message",
    cancelled: false,
  });
  /* 결제창에서 취소하고 돌아온 경우(?cancelled=1) — 시트를 다시 열고 월화 팝업 */
  useEffect(() => {
    if (phase !== "ready") return;
    try {
      const u = new URL(window.location.href);
      const payParam = u.searchParams.get("pay");
      const pp = payParam === "bundle" || u.searchParams.get("product") === "bundle" ? "bundle" : "message";
      if (u.searchParams.get("cancelled") === "1") {
        setPay({ open: true, product: pp, cancelled: true });
      } else if (payParam === "message" || payParam === "bundle" || payParam === "combo") {
        /* 홈 '이어보기'·메일 링크 등으로 결제하러 온 경우 — 바로 결제 시트 */
        setPay({ open: true, product: pp, cancelled: false });
      }
      /* combo 는 결제 시트가 주소에서 직접 읽으므로 남겨 둔다 */
      if (payParam && payParam !== "combo") {
        u.searchParams.delete("pay");
        window.history.replaceState(window.history.state, "", u.toString());
      }
    } catch {
      /* 무시 */
    }
  }, [phase]);
  const stickyStartRef = useRef<HTMLDivElement>(null);
  const mainCtaRef = useRef<HTMLDivElement>(null);
  /* 책 소개가 보이는 동안엔 하단 고정 버튼(메시지 결제)을 숨겨 책 버튼을 가리지 않게 */
  const bookRef = useRef<HTMLDivElement>(null);
  const endSeen = useRef(false);
  /* 유료 안내(전체 분석에서 추가로 확인할 내용) 도달 — 주문당 1회 */
  const offerRef = useRef<HTMLDivElement>(null);
  const offerSeen = useRef(false);
  /* 10/30: 유료 안내를 판정 카드 바로 아래로 올리고 그 자리에 구매 버튼 — 이 버튼이 보이면 하단 고정 바는 숨김 */
  const offerCtaRef = useRef<HTMLDivElement>(null);
  const priceRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase !== "ready" || !PAYMENTS_OPEN) return;
    const onScroll = () => {
      const s0 = stickyStartRef.current?.getBoundingClientRect();
      const m = mainCtaRef.current?.getBoundingClientRect();
      /* v2-5-2: 스크롤 30% 이후 하단 고정 버튼 */
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      const pastStart = (!!s0 && s0.top < 0) && docH > 0 && window.scrollY > docH * 0.3;
      const ctaVisible = !!m && m.top < window.innerHeight && m.bottom > 0;
      const bk = bookRef.current?.getBoundingClientRect();
      const bookVisible = !!bk && bk.top < window.innerHeight && bk.bottom > 0;
      /* 결제 안내까지 읽은 손님 수 측정 (주문당 1회) — "도달"과 "결정" 중 어디가 문제인지 보기 위함 */
      const of = offerRef.current?.getBoundingClientRect();
      if (of && of.top < window.innerHeight * 0.75 && !offerSeen.current) {
        offerSeen.current = true;
        logPayEvent(orderNumber, "offer_seen");
      }
      if (ctaVisible && !endSeen.current) {
        endSeen.current = true;
        logPayEvent(orderNumber, "preview_end_seen");
      }
      const oc = offerCtaRef.current?.getBoundingClientRect();
      const offerCtaVisible = !!oc && oc.top < window.innerHeight && oc.bottom > 0;
      setShowSticky(pastStart && !ctaVisible && !bookVisible && !offerCtaVisible);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [phase]);

  /* ---------- 오래된 링크: 미리보기는 메일 링크로, 결제·책은 바로 이어서 ---------- */
  if (phase === "expired") {
    const o = encodeURIComponent(orderNumber);
    return (
      <div className="fade-in mx-auto max-w-lg">
        <FullBleedReading src={readingVideo} poster={readingPoster} minH="min-h-[92svh]">
          <p className="text-xs tracking-[0.35em] text-gold/90">月下緣</p>
          <p className="font-display mt-5 text-[1.2rem] leading-[1.8] text-ivory">
            이 미리보기 링크는
            <br />
            보안을 위해 시간이 지나 닫혔어요.
          </p>
          <p className="mt-3 text-[0.86rem] font-light leading-[1.95] text-ivory-dim">
            사연은 그대로 저장돼 있어요.
            <br />
            신청할 때 받은 메일 <span className="text-ivory">「이야기가 저장되었어요」</span>의 링크로
            <br />
            언제든 다시 열 수 있어요.
          </p>
          <div className="mt-7 flex flex-col gap-2.5">
            <Link
              href={`/apply/complete?order=${o}`}
              className="cta-glow inline-flex h-14 w-full items-center justify-center rounded-full border border-gold/25 bg-gradient-to-b from-burgundy to-burgundy-deep text-[0.95rem] font-medium text-ivory"
            >
              저장된 사연으로 바로 결제하기
            </Link>
            {BOOK_SALES_OPEN && (
              <Link
                href={`/book?order=${o}`}
                className="inline-flex h-12 w-full items-center justify-center rounded-full border border-gold-dim/40 text-[0.88rem] text-gold"
              >
                책 자세히 보기
              </Link>
            )}
          </div>
        </FullBleedReading>
      </div>
    );
  }

  /* ---------- 실패: full-bleed 유지 + 재시도만 (개인화 실패 시 결제 버튼 금지) ---------- */
  if (phase === "delayed") {
    return (
      <div className="fade-in mx-auto max-w-lg">
        <FullBleedReading src={readingVideo} poster={readingPoster} minH="min-h-[86svh]">
          <p className="text-xs tracking-[0.35em] text-gold/90">月下緣</p>
          <p className="font-display mt-5 text-[1.15rem] leading-[1.85] text-ivory">
            월화가 이야기를 읽는 과정이
            <br />
            조금 늦어지고 있어요.
          </p>
          <p className="mt-3 text-[0.85rem] font-light leading-[1.95] text-ivory-dim">
            입력하신 내용은 그대로 남아 있어요.
            <br />
            잠시 후 다시 읽어볼게요.
          </p>
          <button
            type="button"
            onClick={() => {
              if (retryTimer.current) {
                clearTimeout(retryTimer.current);
                retryTimer.current = null;
              }
              tries.current = 0;
              genFails.current = 0;
              setPhase("loading");
              fetchPreview();
            }}
            className="mt-7 inline-flex h-13 w-full items-center justify-center rounded-full border border-gold-dim/40 text-sm text-ivory active:opacity-85"
          >
            다시 읽어보기
          </button>
        </FullBleedReading>
      </div>
    );
  }

  /* ---------- 읽는 중: full-bleed 몰입 전환 (응답 오면 즉시 전환) ---------- */
  if (phase === "loading") {
    if (!showLoading) {
      return <div className="min-h-[100svh] bg-ink" />;
    }
    return (
      <div className="mx-auto max-w-lg">
        <PreviewWaiting name={name} slow={slowNote} />
      </div>
    );
  }

  /* ---------- ready: 무료 = 이해 → 잠금(실행) → 결제 (10/9 개발지시서) ---------- */
  if (!preview) return null;
  const payHref = `/apply/complete?order=${encodeURIComponent(orderNumber)}`;
  /* 메시지 결제는 항상 product=message 를 명시 (책·패키지를 봤다가 돌아와도 메시지 가격으로) */
  const messageHref = `${payHref}&product=message`;
  const bundleHref = `${payHref}&product=bundle`;
  /* 첫 구매 72시간이면 패키지도 할인가 (서버가 보낸 마감 시각이 있을 때만) */
  const offerOn = !!offerEndsAt && offerEndsAt > Date.now();
  const bundleNow = offerOn ? FIRST_OFFER_BUNDLE_PRICE_KRW : bundlePrice();

  const stance = preview.now_plan.stance;
  /* 서버가 준 상황 구분이 없으면(구버전 응답) 무료 결과의 방향으로 판단 */
  const sit: Situation =
    situation ??
    (stance === "hold_boundary" ? "boundary" : stance === "light_contact" ? "light" : "wait");
  const priceText = `${price.toLocaleString()}원`;
  const mainHref = want ? `${payHref}&product=${want}` : messageHref;
  const mainLabel =
    want === "book"
      ? `${name ? `${name}님의 ` : "나의 "}책 받기 · ${BOOK_PRICE_KRW.toLocaleString()}원`
      : want === "bundle"
        ? `월화 패키지로 보기 · ${bundleNow.toLocaleString()}원`
        : `재회 분석 지금 보기 · ${priceText}`; /* 11/27 운영자 요청: 상품 이름이 바로 보이게 */
  /* 11/23: 책·패키지로 들어온 주문은 가격 줄도 버튼과 같은 금액으로 */
  const shownPriceText =
    want === "book" ? `${BOOK_PRICE_KRW.toLocaleString()}원` : want === "bundle" ? `${bundleNow.toLocaleString()}원` : priceText;
  /* 하단 고정 버튼은 폭이 좁아 짧은 문구 */
  const stickyLabel = want ? mainLabel : `재회 분석 지금 보기 · ${priceText}`;
  /* 첫 구매 할인(신청 후 72시간)이 끝나 정가인 주문 — 왜 16,900원인지 밝힘 (11/18) */
  const offerExpired = !want && !offerOn && !isPromoActive() && price === regularPriceFor("message");
  const onCtaClick = (where: string) => {
    trackEvent("payment_cta_click", { order: orderNumber });
    logPayEvent(orderNumber, "preview_cta_click", where);
  };
  /* 결제 링크를 누르면 화면 이동 대신 결제 시트 (책 단독은 기존대로 책 결제 화면으로) */
  const openPay = (e: React.MouseEvent, where: string, href: string) => {
    onCtaClick(where);
    const m = href.match(/product=(message|bundle|book)/);
    const p = m ? m[1] : "message";
    if (p === "book") return;
    e.preventDefault();
    /* 11/20 메타 픽셀: 구매 버튼 클릭 (주문당 1번) */
    px("InitiateCheckout", { value: p === "message" ? price : undefined, currency: "KRW", content_ids: [orderNumber] }, { id: `${orderNumber}_InitiateCheckout`, once: `${orderNumber}_InitiateCheckout` });
    setPay({ open: true, product: p as "message" | "bundle", cancelled: false });
  };
  const lock = LOCK_COPY[sit];
  /* 잠긴 항목을 누르면 바로 가격·구매 안내로 (10/30: 잠긴 카드 클릭 7명) */
  const scrollToOffer = () => {
    const el = offerCtaRef.current ?? priceRef.current;
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 140, behavior: "smooth" });
    logPayEvent(orderNumber, "preview_lock_click", "card_first_line");
  };
  const scrollToPrice = () => {
    const el = priceRef.current ?? mainCtaRef.current;
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const onLockClick = (n: number) => {
    logPayEvent(orderNumber, "preview_lock_click", `lock${n}`);
    if (PAYMENTS_OPEN) scrollToPrice();
  };
  const badge = priceBadge(price);

  /* 판정 카드 4개 — 짧게, 1~2초 안에 읽히게 */
  const verdictCards: Array<{ k: string; v: string }> = [
    { k: sit === "lover" ? "지금 대화" : "지금 연락", v: sit === "boundary" ? CONTACT_VERDICT.hold_boundary : CONTACT_VERDICT[stance] },
    { k: "현재 관계", v: preview.relationship_state.label },
    { k: "가장 위험한 행동", v: preview.verdict?.risk ?? shortAction(preview.cautions[0]?.action ?? "") },
    { k: "지금 필요한 것", v: preview.verdict?.need ?? NEED_DEFAULT[stance] },
  ];
  /* 왜 이렇게 판단했는지 — 구버전 저장본은 기존 해석 문장으로 */
  const reasonsAll =
    preview.reasons && preview.reasons.length
      ? preview.reasons
      : [firstSentence(preview.relationship_state.text), firstSentence(preview.partner_reading.text)];
  /* 11/19: 사연 인용 문장(‘…’라고 쓰셨어요)은 맨 위 헤더로 올리고, 판단 근거에서는 중복 제거 */
  const quoteLine = /^[‘'“"]/.test((reasonsAll[0] ?? "").trim()) ? reasonsAll[0] : null;
  /* v2-4: 판단 근거에도 사연 인용을 그대로 둔다 (인용 → 사실 → 판단) */
  const reasons = reasonsAll;
  const risky = sit === "boundary";
  /* v2-2: 4컷 카드 문구 — 저장된 미리보기에서 만들어 새로고침해도 같다 */
  const splitFirst = (s: string): [string, string] => {
    const m = s.match(/^(.+?[요다]\.)\s+(.+)$/);
    return m ? [m[1], m[2]] : [s, ""];
  };
  const [qa, qb] = quoteLine ? splitFirst(quoteLine) : ["", ""];
  const card1 = quoteLine && !risky ? qa : reasonsAll[0] ?? "";
  const card2 = quoteLine && !risky && qb ? qb : (quoteLine ? reasonsAll[2] : reasonsAll[1]) ?? firstSentence(preview.partner_reading.text);
  const card3 = risky
    ? "지금은 연락보다 나를 지키는 게 먼저예요."
    : wish === "let_go" || wish === "understand_my_heart"
      ? "서두르지 않아도 괜찮아요. 지금은 마음을 정리할 순서부터예요."
      : stance === "light_contact"
        ? "지금은 짧고 가벼운 연락 한 번이 가능한 흐름이에요."
        : sit === "lover"
          ? "지금 바로는 아니어도, 조건이 채워지면 한 번 짧게 이야기를 꺼내 볼 수 있는 흐름이에요."
          : "지금 바로는 아니어도, 조건이 채워지면 한 번 짧게 연락해 볼 수 있는 흐름이에요.";
  const readCards: ReadCard[] = [
    { img: "/wolhwa/reading-poster.webp", text: card1, tag: quoteLine && !risky ? "내가 쓴 이야기에서" : "내 사연에서" },
    { img: "/wolhwa/wolhwa-gaze.webp", text: card2, tag: "월화가 읽은 것" },
    { img: "/wolhwa/ritual-letter.webp", text: card3, tag: "지금 흐름" },
    risky
      ? { img: null, text: "두렵거나 위협을 느낀다면 혼자 견디지 마세요. 지금은 내 일상과 안전을 먼저 지켜요.", tag: "먼저 나를 지키기" }
      : { img: null, text: "", tag: sit === "lover" ? "내 사연으로 쓴 첫마디" : "내 사연으로 쓴 첫 문장", cta: `${sit === "lover" ? "내 사연으로 첫마디 받기" : "내 사연으로 첫 문장 받기"} · ${priceText}` },
  ];
  /* ---------- 11/20 지시문 v3: 첫 화면 = 질문 → 현재 판단 → 근거 → 오늘 할 행동 → 알 수 없는 것 ---------- */
  const factSentence = (quoteLine ? reasonsAll[1] : reasonsAll[0]) ?? "";
  const interpSentence =
    (quoteLine ? qb || reasonsAll[2] : reasonsAll[1]) ?? firstSentence(preview.partner_reading.text);
  /* 판단에 영향을 준 내용 — 고객이 실제로 쓴 문장(인용)과 선택한 사실만. 없는 말을 만들지 않음 */
  /* 11/21: 안전 우려 사연은 원문을 그대로 인용하지 않되, '구체적 장면이 없다'고 잘못 말하지 않는다 */
  const safetyFact = "사연에 다툼 중 위협이나 강압으로 느껴질 수 있는 장면이 적혀 있어요.";
  const evidence = [safety ? safetyFact : quoteLine ? qa : null, factSentence].filter((x): x is string => !!x);
  const evidenceGap = !quoteLine && !safety
    ? "사연에 구체적인 장면이나 말이 많지 않아, 선택한 정보 위주로 판단했어요."
    : null;
  /* 오늘 할 행동 하나 — 무엇을·언제·어떻게. 안전 안내는 결제와 무관하게 무료 */
  const todayAction: { what: string; why: string } = safety
    ? {
        what: "오늘 안에 믿을 수 있는 사람 한 명에게 지금 상황을 짧게 알려 두세요.",
        why: "위협이나 강압이 있었다면 혼자 버티지 않는 것이 먼저예요. 지금은 상대의 반응보다 내 일상과 안전을 지키는 쪽을 먼저 정해요.",
      }
    : sit === "boundary"
      ? {
          what: "오늘 연락하고 싶어지면, 보내기 전에 휴대폰을 내려놓고 10분 동안 그 마음을 메모장에 적어 두세요.",
          why: "상대가 거리를 둔 상황에서는 그 뜻을 존중하는 것이 먼저예요. 적어 두면 보내지 않고도 마음이 조금 가라앉아요.",
        }
      : wish === "let_go" || wish === "understand_my_heart"
        ? {
            what: "오늘 밤 자기 전, 그 사람이 떠오른 순간과 그때의 내 마음을 세 줄로 적어 보세요.",
            why: "무엇이 가장 아픈지가 보여야 정리할 순서도 정할 수 있어요.",
          }
        : sit === "lover"
          ? {
              what: "오늘은 서운했던 장면 하나를 ‘나는 ~할 때 ~했어’ 한 문장으로만 적어 두세요.",
              why: "상대를 탓하지 않고 내 마음만 말하는 문장이, 다시 이야기를 꺼낼 때 첫마디의 재료가 돼요.",
            }
          : stance === "light_contact"
            ? {
                what: "오늘은 안부 한 줄을 두 문장 이내로 써 두고, 내일 낮에 다시 읽어 본 뒤 보낼지 정하세요.",
                why: "밤에 쓴 문장은 감정이 실려 길어지기 쉬워요. 하루 묵히면 부담 없는 길이로 줄어요.",
              }
            : {
                what: "오늘은 보내고 싶은 말을 메모장에 한 번 써 두고, 보내지 않은 채 하루 두세요.",
                why: "감정이 가장 높을 때 쓴 문장을 걸러 내면, 나중에 보낼 첫 문장이 훨씬 짧고 가벼워져요.",
              };
  const unknownLine =
    sit === "boundary"
      ? "상대가 앞으로 어떻게 할지는 지금 정보만으로 알 수 없어요. 그래서 상대의 반응보다 내가 지킬 기준을 먼저 정리해요."
      : "상대의 실제 속마음과 정확한 연락 시점은 지금 정보만으로 알 수 없어요. 전체 결과도 그것을 확정해 주지는 않고, 내 사연에 맞는 기준과 행동을 정리해 드려요.";
  /* 유료 구성 — 구성 이름보다 실제로 받는 내용 (실제 결과 part_06·11·12·13·01 과 일치) */
  const components: Array<[string, string]> = [
    ["사연 분석", "판단에 영향을 준 사실과 지금 상황의 해석"],
    ["앞으로 24시간", "오늘 할 행동·피할 행동과 그 이유"],
    ["앞으로 7일", "단계별 행동과 점검 기준"],
    [
      sit === "boundary" ? "흔들릴 때" : "상황별 대응",
      sit === "boundary"
        ? "연락하고 싶어질 때·상대 소식을 접했을 때 바로 할 행동"
        : sit === "lover"
          ? "상대가 받아줄 때·짧게 넘길 때·피할 때의 다음 말"
          : "반가운 답·단답·무응답일 때 각각의 다음 행동",
    ],
    ["월화의 편지", "사연에 맞춰 정리한 감정과 경계에 관한 글"],
    ["21일 가이드", "매일 하나씩 실행하거나 기록할 행동과 질문"],
  ];
  const bridge = preview.bridge && preview.bridge.length ? preview.bridge : lock.bridge;
  /* 11/20 v3: 안전 우려 사연은 '대화 이어가기' 전제 문구 대신 안전 중심 주의사항 (위협·강압을 축소하지 않음) */
  const donts = safety
    ? [
        { action: "상대를 직접 만나거나 혼자 찾아가기", why: "위협이나 강압이 있었다면, 직접 만나는 자리가 가장 위험해질 수 있어요." },
        { action: "상대의 요구나 압박에 바로 응답하기", why: "급하게 답하지 않아도 괜찮아요. 믿을 수 있는 사람과 먼저 상의해요." },
        { action: "위협받은 메시지·기록을 지우기", why: "나중에 도움을 요청할 때 필요할 수 있어요. 지우지 말고 따로 보관해 두세요." },
      ]
    : preview.cautions.slice(0, 3);

  const ctaButton = (where: string, label: string, href = mainHref) => (
    <Link
      href={href}
      onClick={(e) => openPay(e, where, href)}
      className="cta-glow inline-flex min-h-14 w-full items-center justify-center rounded-full border border-gold/30 bg-gradient-to-b from-burgundy to-burgundy-deep px-5 py-3 text-center text-[0.97rem] font-semibold text-ivory transition-opacity active:opacity-85"
    >
      {label}
    </Link>
  );

  const dontsBlock = (
<section className="mt-10 px-6">
        <div className="mx-auto max-w-[640px]">
          <p className="font-display text-[1.08rem] font-semibold text-ivory">오늘은 이것만 하지 마세요</p>
          <ul className="mt-3 flex flex-col gap-2">
            {(safety ? donts : donts.slice(0, 1)).map((c, i) => (
              <li key={i} className="rounded-xl border border-gold-dim/20 bg-ink-soft px-4 py-3">
                <p className="flex gap-2 text-[0.92rem] font-medium leading-[1.6] text-ivory">
                  <span aria-hidden className="text-thread">✕</span>
                  <span className="min-w-0">{c.action}</span>
                </p>
                <p className="mt-1 pl-5 text-[0.8rem] font-light leading-[1.8] text-ivory-dim">{c.why}</p>
              </li>
            ))}
            {/* 11/23 지시문 P1: 나머지는 잠금 — 실제 문장은 화면(DOM)에 넣지 않는다 */}
            {!safety &&
              donts.slice(1).map((_, i) => (
                <li key={`lock${i}`}>
                  <button
                    type="button"
                    onClick={() => onLockClick(10 + i)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-dashed border-gold-dim/40 bg-ink-soft/60 px-4 py-3 text-left"
                  >
                    <span className="flex min-w-0 gap-2 text-[0.9rem] leading-[1.6] text-ivory-dim">
                      <span aria-hidden className="text-thread">✕</span>
                      <span aria-hidden className="select-none blur-[4px]">내 사연에서 피해야 할 행동</span>
                      <span className="sr-only">잠긴 항목</span>
                    </span>
                    <span className="shrink-0 text-[0.76rem] text-burgundy">🔒 전체 결과에서</span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      </section>
  );

  return (
    <div className="paper fade-in min-h-[100svh] pb-28">
      {/* ---------- 01. 결과 헤더 — 11/20 지시문 v3: 캐릭터는 작게, 바로 질문과 답 ---------- */}
      {/* 11/23 운영자 요청: 맨 위에 월하연 홈으로 돌아가는 줄 */}
      <nav className="border-b border-gold-dim/20 px-6" aria-label="월하연 홈">
        <div className="mx-auto flex h-12 max-w-[640px] items-center justify-between">
          <BrandLogo size={20} />
          <Link href="/home" className="rounded-full border border-gold-dim/40 px-3.5 py-1.5 text-[0.78rem] text-ivory-dim">
            홈으로
          </Link>
        </div>
      </nav>
      <header className="px-6 pb-1 pt-5">
        <div className="mx-auto flex max-w-[640px] items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/wolhwa/v4/avatar.webp" alt="" aria-hidden className="h-12 w-12 shrink-0 rounded-full border-2 border-gold-dim object-cover object-[50%_18%]" />
          <div className="min-w-0">
            <p className="text-[0.7rem] tracking-[0.2em] text-gold">月下緣 · 무료 미리보기</p>
            <h1 className="font-display mt-0.5 text-[1.2rem] font-bold leading-snug text-ivory">
              {name ? `${name}님의 사연을 읽었어요` : "들려준 사연을 읽었어요"}
            </h1>
          </div>
        </div>
      </header>

      {/* ---------- 11/23 운영자 요청 v2: 월화가 대화하듯 풀이 — 화면 가득 찬 영상 + 말풍선 ---------- */}
      {(() => {
        const q = ASKED[wish] ?? ASKED.find_direction;
        /* 11/18 운영자 요청 3-2: 연락하고 싶어 온 손님에게 첫 답이 '멈춰라'가 되지 않게 — 조건부 진행.
           위험·차단 사연(boundary)과 '정리/내 마음' 질문은 연락을 권하지 않는다(거리두기 신호를 축소하지 않음). */
        const label = preview.relationship_state.label;
        const oneLine =
          safety
            ? "연락하고 싶은 마음이 드는 건 자연스러워요. 다만 위협이나 강압이 있었다면 지금은 연락보다 내 안전을 지키는 게 먼저예요."
            : sit === "boundary"
              ? "연락하고 싶은 마음이 드는 건 자연스러워요. 다만 상대가 거리를 둔 지금은 그 뜻을 존중하고, 내 마음을 먼저 돌보는 흐름이에요."
              : wish === "let_go" || wish === "understand_my_heart"
                ? `서두르지 않아도 괜찮아요. 지금 두 사람은 ‘${label}’예요.`
                : stance === "wait"
                  ? sit === "lover"
                    ? "지금 바로는 아니어도, 조건이 채워지면 한 번 짧게 이야기를 꺼내 볼 수 있는 흐름이에요."
                    : "지금 바로는 아니어도, 조건이 채워지면 한 번 짧게 연락해 볼 수 있는 흐름이에요."
                  : `${CONTACT_VERDICT[stance]}. 지금 두 사람은 ‘${label}’예요.`;
        const who = name ? `${name}님` : "당신";
        const intro = (preview.intro_lines ?? []).filter(Boolean).slice(0, 3);
        const watch = (preview.now_plan.watch ?? []).filter(Boolean);
        const rule = preview.now_plan.decide_rule ?? "";
        const modes = (preview.partner_reading.modes ?? []).slice(0, 3);
        const relText = firstSentence(preview.relationship_state.text);
        const partnerText = firstSentence(preview.partner_reading.text);
        /* 답의 모양만 보이는 잠금 칩 (묘수사주 비교 4번) — 실제 답은 화면에 넣지 않음 */
        const chips: Array<[string, string]> =
          sit === "boundary"
            ? [["흔들릴 때 바로 할 행동", "상황 2가지로"], ["7일 회복 순서", "하루 하나씩"], ["다시 연락이 오면", "답할지·말지 기준"]]
            : sit === "lover"
              ? [["이야기를 꺼내도 되는 때", "조건과 시점으로"], ["내 사연으로 쓴 첫마디", "두 줄 이내 3개"], ["반응별 다음 말", "받아줄 때·넘길 때·피할 때"]]
              : [["연락해도 되는 때", "조건과 시점으로"], ["내 사연으로 쓴 첫 문장", "두 줄 이내 3개"], ["답이 왔을 때 다음 행동", "반가움·단답·무응답"]];
        const lockBtn = (n: number, text: string, sub?: string) => (
          <button
            type="button"
            onClick={() => onLockClick(n)}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-[#c9a7b1] bg-[#fbf3f5] px-3.5 py-2.5 text-left"
          >
            <span className="min-w-0">
              <span className="block text-[0.86rem] font-semibold text-[#2a2326]">{text}</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-[0.76rem] text-[#6a5f61]">
                <span aria-hidden className="select-none rounded bg-[#e9d9de] px-1.5 tracking-[0.2em] text-transparent">▒▒▒▒▒▒</span>
                {sub}
              </span>
            </span>
            <span aria-hidden className="shrink-0 text-[0.76rem] font-semibold text-[#69263b]">🔒 열기</span>
          </button>
        );
        return (
          <>
            {/* 장면 1 — 말을 건네는 월화 */}
            <section className="mt-1" aria-label="월화가 읽은 내 사연">
              {/* 11/27 운영자 요청: 장면 1·2가 끊겨 보여 한 장면으로 이음. 얼굴이 말풍선에 가리지 않는 상반신 루프(얼굴은 위쪽), 말풍선은 아래쪽부터 */}
              <TalkMedia video="/book/v3/w-reading.mp4" image="/book/v3/w-reading.webp" alt="편지를 읽는 월화" />
              <TalkThread
                className="relative z-10 -mt-[20%]"
                lines={[
                  ...(intro.length
                    ? intro.map((t, i) => ({ who: "w" as const, text: t, strong: i === 0 }))
                    : [{ who: "w" as const, text: `${who}의 이야기를 끝까지 읽었어요.`, strong: true }]),
                  ...(quoteLine && !safety ? [{ who: "me" as const, text: qa, tag: "내가 쓴 이야기" }] : []),
                  { who: "w" as const, text: quoteLine && !safety ? `그 한 줄에서 오래 멈췄어요. ${who}이 물어본 것부터 답할게요.` : `${who}이 물어본 것부터 답할게요.` },
                ]}
              />
            </section>

            {/* 11/30 운영자 요청 A-1~6: 판단을 먼저 — 지수·신호등·연락 시점·궁합·첫 문장 (안전 우려 사연은 숨김) */}
            {signals && !safety && <SignalPanel s={signals} name={name} orderNumber={orderNumber} onLock={onLockClick} />}
            {/* 장면 2 — 설명하는 월화: 질문 → 판단 → 근거 → 가능성 → 기간 → 잠금 */}
            <section className="mt-6" aria-label="내 질문과 월화의 판단">
              {/* 11/27 운영자 요청: 글이 길어지는 판단 구간 앞에 루프 하나 — 얼굴이 위쪽인 상반신(휴대폰 보는 월화), 말풍선은 아래쪽부터 */}
              {/* 11/30 C-2: 신호 패널이 있으면 큰 영상 루프는 빼서 결제 버튼까지 짧게 */}
              {!(signals && !safety) && <TalkMedia video="/book/v3/w-phone2.mp4" image="/book/v3/w-phone2.webp" alt="휴대폰을 보는 월화" />}
              <TalkThread
                className={signals && !safety ? "relative z-10" : "relative z-10 -mt-[20%]"}
                lines={[
                  { who: "me", text: `“${q.q}”`, tag: name ? `${name}님이 물어본 질문` : "내가 물어본 질문" },
                  { who: "w", text: oneLine, tag: "월화의 현재 판단", strong: true },
                  { who: "w", text: `지금 두 사람은 ‘${label}’ 상태로 읽혀요. ${relText}` },
                  ...(!safety && partnerText
                    ? [{
                        who: "w" as const,
                        tag: "그 사람 쪽 — 가능성으로만",
                        text: (
                          <>
                            {modes.length > 0 && <>사연으로 보면 {modes.map((m) => `‘${m}’`).join(", ")} 쪽 반응이 섞여 보여요. </>}
                            {partnerText}
                            <span className="mt-1 block text-[0.76rem] text-[#6a5f61]">확인한 속마음이 아니라, 입력한 사실로 본 가능성이에요.</span>
                          </>
                        ),
                      }]
                    : []),
                  {
                    who: "w",
                    tag: "이렇게 본 이유",
                    text: (
                      <>
                        {evidence.map((e, i) => (
                          <span key={i} className="block">· {e}</span>
                        ))}
                        {evidenceGap && <span className="mt-1 block text-[0.76rem] text-[#6a5f61]">{evidenceGap}</span>}
                      </>
                    ),
                  },
                  ...(!safety && preview.now_plan.period
                    ? [{ who: "w" as const, text: <>그래서 지금은 <b>‘{NOW_STANCE_LABELS[stance] ?? ""}’</b> 흐름이고, 기준이 되는 기간은 <b>{preview.now_plan.period}</b>예요.</> }]
                    : []),
                  ...(!safety && watch.length > 0
                    ? [
                        { who: "w" as const, text: `이 기간에 살펴볼 신호가 ${watch.length}개 있어요. 첫 번째만 먼저 알려 드릴게요.` },
                        {
                          who: "raw" as const,
                          node: (
                            <div className="ml-10 flex flex-col gap-2">
                              <div className="rounded-xl border border-[#ecdfd0] bg-white px-3.5 py-2.5 text-[0.9rem] leading-[1.65] text-[#2a2326]">
                                <b className="text-[#69263b]">①</b> {watch[0]}
                              </div>
                              {watch.slice(1).map((_, i) => (
                                <div key={i}>{lockBtn(20 + i, i === 0 ? "② 두 번째 신호" : "③ 세 번째 신호", "내 사연 기준으로")}</div>
                              ))}
                            </div>
                          ),
                        },
                      ]
                    : []),
                  ...(!safety && rule.length > 20
                    ? [{
                        who: "w" as const,
                        tag: "다음 행동을 정하는 기준",
                        text: (
                          <>
                            {cutHalf(rule)}…
                            <button type="button" onClick={() => onLockClick(30)} className="ml-1 text-[0.8rem] font-semibold text-[#69263b] underline underline-offset-2">
                              🔒 뒷부분 보기
                            </button>
                          </>
                        ),
                      }]
                    : []),
                  {
                    who: "w",
                    tag: "오늘 할 행동 하나 · 무료",
                    strong: true,
                    text: (
                      <>
                        {todayAction.what}
                        <span className="mt-1 block text-[0.82rem] font-normal text-[#6a5f61]">{todayAction.why}</span>
                      </>
                    ),
                  },
                  {
                    who: "raw",
                    node: (
                      <div className="ml-10 rounded-xl border border-[#ecdfd0] bg-white px-3.5 py-3">
                        <p className="text-[0.74rem] font-semibold text-[#8a6a33]">{sit === "boundary" ? "7일 회복 순서" : "앞으로 7일"}</p>
                        <div className="mt-2 grid grid-cols-7 gap-1 text-center">
                          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                            <button key={d} type="button" onClick={() => d > 1 && onLockClick(40 + d)} className="flex flex-col items-center gap-1">
                              <span className={`flex h-8 w-8 items-center justify-center rounded-full text-[0.8rem] font-semibold ${d === 1 ? "bg-[#69263b] text-[#fbf7f2]" : "border border-dashed border-[#c9a7b1] text-[#a3243a]"}`}>
                                {d === 1 ? "✓" : "?"}
                              </span>
                              <span className="text-[0.66rem] text-[#6a5f61]">{d === 1 ? "오늘" : `${d}일`}</span>
                            </button>
                          ))}
                        </div>
                        <p className="mt-2 text-[0.76rem] leading-[1.6] text-[#6a5f61]">오늘 할 일은 위에 드렸어요. 2~7일째 할 일은 내 사연으로 정리돼요 🔒</p>
                      </div>
                    ),
                  },
                  /* 11/27 운영자 요청: 7일 순서 다음, 궁금한 질문 앞에 루프 하나 — 얼굴이 위쪽인 '글 쓰는 월화', 위아래는 흐리게 */
                  ...(signals && !safety
                    ? []
                    : [{
                        who: "raw" as const,
                        node: (
                          <div className="pointer-events-none -mx-4 -mb-[4%] mt-4">
                            <TalkMedia video="/book/v3/w-final.mp4" image="/book/v3/w-final.webp" alt="편지를 쓰는 월화" />
                          </div>
                        ),
                      }]),
                  { who: "w", text: "그리고 아마 다음은 이게 궁금할 거예요." },
                  ...q.next.map((t) => ({ who: "me" as const, text: t })),
                  { who: "w", text: `그 답은 ${who}의 사연으로만 쓸 수 있어서, 여기까지만 보여 드려요.` },
                  {
                    who: "raw",
                    node: (
                      <div className="ml-10 flex flex-col gap-2">
                        {chips.map(([t, s], i) => (
                          <div key={t}>{lockBtn(50 + i, t, s)}</div>
                        ))}
                      </div>
                    ),
                  },
                  {
                    who: "w",
                    text: (
                      <span className="text-[0.84rem] text-[#6a5f61]">
                        <b className="font-semibold text-[#2a2326]">지금 알 수 없는 것</b> · {unknownLine}
                      </span>
                    ),
                  },
                  /* 11/27 운영자 요청: 첫 번째 가격·구매 버튼은 너무 빨리 나와서 뺌 (아래 가격 카드·하단 버튼은 그대로) */
                ]}
              />
              {facts.length > 0 && (
                <details className="mx-auto mt-3 max-w-[640px] px-6 text-[0.8rem] text-ivory-dim">
                  <summary className="cursor-pointer select-none">내가 입력한 내용 보기</summary>
                  <p className="mt-1.5 leading-[1.7]">{facts.join(" · ")}</p>
                </details>
              )}
            </section>
          </>
        );
      })()}
      <div ref={stickyStartRef} aria-hidden />

      {!PAYMENTS_OPEN && dontsBlock}


      {/* ---------- 4. 전체 결과에서 받는 것 (유형별) ---------- */}
      {/* 11/23 재구성 ③ v2: 붉은 실을 든 월화 — 화면 가득, 위아래 흐리게 + 말풍선 */}
      <section className="mt-8" aria-label="이어서 열리는 것">
        <TalkMedia image="/wolhwa/v4/thread.webp" alt="붉은 실을 든 월화" ratio="aspect-[4/5]" pos="object-[50%_25%]" />
        <TalkThread
          className="relative z-10 -mt-[22%]"
          lines={[
            { who: "w", text: `여기까지가 무료로 드릴 수 있는 부분이에요.`, strong: true },
            { who: "w", text: `이 실 끝에 이어지는 건, ${name ? `${name}님` : "당신"}의 사연으로만 쓸 수 있는 것들이에요.` },
          ]}
        />
      </section>
      <section className="mt-5 px-6">
        <div ref={offerRef} className="shadow-paper mx-auto max-w-[640px] rounded-2xl border border-gold-dim bg-ink-soft px-5 py-6">
          <p className="font-display text-[1.2rem] font-bold leading-snug text-ivory">{lock.title}</p>
          <p className="mt-2 text-[0.9rem] leading-[1.75] text-ivory-dim">{lock.desc}</p>
          <p className="mt-5 text-[0.76rem] font-semibold tracking-wider text-gold">내 사연으로 이어서 열리는 것</p>
          <ul className="mt-2 flex flex-col gap-2">
            {lock.items.slice(0, 3).map((it, i) => (
              <li key={it.t}>
                <button
                  type="button"
                  onClick={() => onLockClick(i + 1)}
                  className="block w-full rounded-xl border border-gold-dim bg-ink px-4 py-2.5 text-left transition-colors active:border-burgundy/60"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[0.92rem] font-medium text-ivory">{it.t}</span>
                    <span aria-hidden className="shrink-0 text-[0.78rem] text-burgundy">🔒 열기</span>
                  </span>
                  {/* 11/19 운영자 요청: 첫 줄 앞부분은 보이고 뒤는 흐리게 — 무엇이 들어 있는지 감이 오게 */}
                  {(() => {
                    const w = it.ph.split(" ");
                    const k = Math.max(1, Math.ceil(w.length / 2));
                    return (
                      <span className="mt-0.5 block select-none text-[0.84rem] leading-[1.6] text-ivory-dim">
                        <span>{w.slice(0, k).join(" ")} </span>
                        {/* 11/23 지시문 P1: 흐린 부분에도 실제 문장을 넣지 않는다 */}
                        <span aria-hidden className="blur-[4px]">{"내 사연에 맞춘 문장".slice(0, Math.max(4, w.slice(k).join(" ").length))}</span>
                        <span aria-hidden className="block blur-[4px]">내 사연의 상황과 시점에 맞춰 이어지는 설명</span>
                      </span>
                    );
                  })()}
                </button>
              </li>
            ))}
          </ul>
          {/* 받는 것 3줄은 바로 아래 가격 카드에 있어 여기서는 '함께 드려요'만 (11/23 재구성 후 중복 정리) */}
          <p className="mt-4 text-[0.78rem] leading-[1.7] text-ivory-dim">
            함께 드려요 · {components.map(([k]) => k).join(" · ")}
          </p>
        </div>
      </section>

      {PAYMENTS_OPEN && (
        <>
          {/* ---------- 7. 가격과 구매 버튼 ① ---------- */}
          <section className="mt-8 px-6">
            <div ref={offerCtaRef} className="mx-auto max-w-[640px]">
              <div ref={priceRef} aria-hidden />
              <ul className="mb-4 flex flex-col gap-1.5 rounded-xl border-2 border-burgundy/40 bg-[#f6e9ec] px-4 py-3.5">
                {RECEIVE[sit].lines.map((l) => (
                  <li key={l} className="flex gap-2 text-[0.95rem] font-semibold leading-[1.5] text-ivory">
                    <span aria-hidden className="text-burgundy">✓</span>
                    <span className="min-w-0">{l}</span>
                  </li>
                ))}
              </ul>
              <p className="mb-2 text-center text-[0.84rem] text-ivory-dim">
                {!want && badge.strike !== null && <span className="mr-1.5 line-through">{badge.strike.toLocaleString()}원</span>}
                {!want && badge.strike !== null && <span className="mr-1">→ 첫 구매</span>}
                <b className="text-burgundy">{shownPriceText}</b> · 1회 결제 · 정기결제 없음
              </p>
              {offerExpired && (
                <p className="-mt-1 mb-2 text-center text-[0.74rem] text-ivory-dim">첫 구매 할인(신청 후 72시간)이 끝나 정가로 안내돼요</p>
              )}
              {ctaButton("offer", mainLabel)}
              <ul className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[0.74rem] font-semibold text-ivory">
                <li>✓ 결과 열기 전 {REFUND_WINDOW_DAYS}일 안 전액 환불</li>
                <li>✓ {DELIVERY_TIME_TEXT} 도착</li>
                <li>✓ 정기결제 없음</li>
              </ul>
              <p className="mt-1.5 text-center text-[0.72rem] leading-[1.8] text-ivory-dim">
                결제 후 결과 생성이 시작돼요 · 링크를 이메일로도 보내 드려요
              </p>
            </div>
          </section>

          {/* 11/30 C-2: '오늘은 이것만 하지 마세요'는 첫 가격 카드 아래로 */}
          {dontsBlock}

          {/* ---------- 11/23 재구성 ⑤ v2: 편지 장면 화면 가득 + 월화가 편지 첫 줄을 읽어 줌 ---------- */}
          <section className="mt-10" aria-label="결제 후 받는 편지">
            <TalkMedia image="/wolhwa/v4/letter.webp" alt="촛불 아래 편지를 읽는 월화" pos="object-[50%_65%]">
              <div className="absolute inset-x-6 top-[22%] mx-auto max-w-[600px]">
                <p className="text-[0.72rem] tracking-[0.2em] text-[#d8b878] [text-shadow:0_1px_8px_rgba(0,0,0,0.7)]">결제하면 바로</p>
                <p className="font-display mt-1 text-[1.15rem] font-bold leading-snug text-[#f3ece2] [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
                  월화가 {name ? `${name}님의 ` : ""}사연으로
                  <br />
                  {sit === "lover" ? "첫마디와 편지를 써요" : sit === "boundary" ? "회복 계획과 편지를 써요" : "첫 문장과 편지를 써요"}
                </p>
                <p className="mt-1.5 text-[0.8rem] text-[#e6dccb] [text-shadow:0_1px_8px_rgba(0,0,0,0.8)]">{DELIVERY_TIME_TEXT} · 링크는 이메일로도 보내 드려요</p>
              </div>
            </TalkMedia>
            {(() => {
              const ex = (preview.preview_letter_excerpt ?? []).filter(Boolean);
              if (!ex.length) return null;
              return (
                <TalkThread
                  className="relative z-10 -mt-[20%]"
                  lines={[
                    { who: "w", text: "편지 첫 줄만 먼저 읽어 드릴게요." },
                    {
                      who: "raw",
                      node: (
                        <div className="ml-10 rounded-2xl border border-[#e3d3bd] bg-[#fffaf1] px-4 py-3.5 font-serif text-[0.94rem] leading-[1.9] text-[#2a2326] shadow-[0_4px_16px_rgba(60,30,40,0.08)]">
                          <p>{ex[0]}</p>
                          {ex[1] && <p className="mt-1">{cutHalf(ex[1], 0.4)}…</p>}
                          <p aria-hidden className="mt-1 select-none blur-[5px]">내 사연에 맞춰 이어지는 월화의 편지 문장이 여기에 이어져요.</p>
                          <button type="button" onClick={() => onLockClick(60)} className="mt-2 text-[0.8rem] font-semibold text-[#69263b] underline underline-offset-2">
                            🔒 편지 전체 읽기
                          </button>
                        </div>
                      ),
                    },
                  ]}
                />
              );
            })()}
          </section>

          {/* ---------- 6. 실제 이용 후기 — 11/30 운영자 요청(C-1): 아래 PreviewExtras 후기와 겹쳐서 숨김 ---------- */}
          {SHOW_DUP_REVIEWS && proof && proof.reviews.length > 0 && (
            <section className="mt-8 px-6" aria-label="실제 이용 후기">
              <div className="mx-auto max-w-[640px]">
                <p className="text-[0.76rem] font-semibold tracking-wider text-gold">실제 이용 후기</p>
                <div className="mt-2 flex flex-col gap-2">
                  {proof.reviews.slice(0, 3).map((r, i) => (
                    <div key={i} className="rounded-xl border border-gold-dim/25 bg-ink-soft px-4 py-3">
                      <p className="text-[0.84rem] leading-[1.7] text-ivory">“{r.body}{r.body.length >= 120 ? "…" : ""}”</p>
                      <p className="mt-1 text-[0.72rem] text-ivory-dim">
                        <span className="text-gold">{"★".repeat(Math.max(1, Math.min(5, r.rating)))}</span> · {r.name} · {r.month} · 관계 리추얼 구매자{r.incentive ? " · 후기 혜택 제공" : ""}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* 11/27 운영자 요청: 미리보기 풍부하게 — 후기 · 받는 것(POINT 1~4) · SNS·유튜브 · 칼럼 */}
          <PreviewExtras
            kind="ritual"
            visitors={totals?.visitors ?? 0}
            afterReviews={
              totals ? (
                <div className="mt-8" style={{ ["--color-ivory" as string]: "#e8ddc8", ["--color-ivory-dim" as string]: "#a2977f" } as React.CSSProperties}>
                  <Totals totals={totals} />
                </div>
              ) : null
            }
          />

        </>
      )}

      {/* ---------- 2. 이렇게 판단한 근거 — 입력 사실 → 해석 → 행동 ---------- */}
      <section className="mt-8 px-6" aria-label="이렇게 판단한 근거">
        <div className="mx-auto max-w-[640px]">
          <p className="text-[0.76rem] font-semibold tracking-wider text-gold">이렇게 판단한 근거</p>
          <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-gold-dim/25 bg-ink-soft px-5 py-5">
            <div>
              <p className="text-[0.74rem] font-semibold text-burgundy">입력한 사실</p>
              {(safety ? [safetyFact, factSentence] : quoteLine ? [qa, factSentence] : [factSentence]).filter(Boolean).map((r, i) => (
                <p key={i} className="mt-1 text-[0.9rem] leading-[1.85] text-ivory">{r}</p>
              ))}
            </div>
            <div>
              <p className="text-[0.74rem] font-semibold text-burgundy">해석</p>
              <p className="mt-1 text-[0.9rem] font-light leading-[1.85] text-ivory">{interpSentence}</p>
              <p className="mt-1 text-[0.78rem] leading-[1.7] text-ivory-dim">상대의 실제 마음을 확인한 것은 아니고, 입력한 사실로 볼 수 있는 가능성이에요.</p>
            </div>
            <div>
              <p className="text-[0.74rem] font-semibold text-burgundy">그래서 지금</p>
              <p className="mt-1 text-[0.9rem] leading-[1.85] text-ivory">{firstSentence(preview.now_plan.why)}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- 5. 결과 예시 — 11/30 운영자 요청: 위 '결과에서 받는 것 POINT'와 반복이라 숨김 ---------- */}
      {SHOW_DUP_EXAMPLES && (
      <section className="mt-8 px-6" aria-label="실제 결과 화면 예시">
        <div className="mx-auto max-w-[640px]">
          <ResultCaptures
            orderNumber={orderNumber}
            name={name || null}
            stanceLabel={NOW_STANCE_LABELS[stance] ?? ""}
            period={preview.now_plan.period}
            kind={sit === "lover" ? "lover" : sit === "boundary" ? "boundary" : "contact"}
            buyLabel={PAYMENTS_OPEN ? mainLabel : null}
            onBuy={(k) => {
              if (!PAYMENTS_OPEN) return;
              onCtaClick(`example_${k}`);
              px("InitiateCheckout", { value: price, currency: "KRW", content_ids: [orderNumber] }, { id: `${orderNumber}_InitiateCheckout`, once: `${orderNumber}_InitiateCheckout` });
              setPay({ open: true, product: want === "bundle" ? "bundle" : "message", cancelled: false });
            }}
          />
          <div className="mt-6">
            <ResultExampleCard kind={sit === "lover" ? "lover" : sit === "boundary" ? "boundary" : "contact"} orderNumber={orderNumber} />
          </div>
        </div>
      </section>
      )}

      {PAYMENTS_OPEN ? (
        <>
          {/* ---------- 결제 직전 FAQ (접힘) ---------- */}
          <section className="mt-10 px-6">
            <div className="mx-auto max-w-[640px]">
              <p className="text-[0.72rem] tracking-wider text-gold/80">결제 전에 많이 묻는 것</p>
              <div className="mt-2 divide-y divide-gold-dim/15 rounded-2xl border border-gold-dim/20 bg-ink-soft">
                {FAQ.map((f) => (
                  <details key={f.q} className="group px-4 py-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[0.88rem] text-ivory">
                      <span>Q. {f.q}</span>
                      <span aria-hidden className="text-ivory-dim transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <p className="mt-2 text-[0.82rem] font-light leading-[1.85] text-ivory-dim">{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>


          {/* ---------- 9. 가격과 구매 버튼 ② · 망설이는 이유 ---------- */}
          <section className="mt-12 px-6">
            <div ref={bookRef} className="mx-auto max-w-[640px] text-center">
              <p className="text-[0.92rem] font-light leading-[1.95] text-ivory">{lock.recap[0]}</p>
              <p className="font-display mt-1 text-[1.02rem] font-semibold leading-[1.8] text-gold">{lock.recap[1]}</p>
              <div ref={mainCtaRef} />
              <div className="mt-5">
              <p className="mb-2 text-center text-[0.84rem] text-ivory-dim">
                {!want && badge.strike !== null && <span className="mr-1.5 line-through">{badge.strike.toLocaleString()}원</span>}
                {!want && badge.strike !== null && <span className="mr-1">→ 첫 구매</span>}
                <b className="text-burgundy">{shownPriceText}</b> · 1회 결제 · 정기결제 없음
              </p>
              {offerExpired && (
                <p className="-mt-1 mb-2 text-center text-[0.74rem] text-ivory-dim">첫 구매 할인(신청 후 72시간)이 끝나 정가로 안내돼요</p>
              )}
              </div>
              {ctaButton("bottom", mainLabel)}
              <p className="mt-2.5 text-[0.74rem] leading-[1.8] text-ivory-dim">
                결제 후 {DELIVERY_TIME_TEXT} 결과 제공 · {CONTENT_VIEW_DAYS}일 동안 다시 열람 · 결과를 열어보기 전이면 {REFUND_WINDOW_DAYS}일 안에 전액 환불
              </p>
              {!want && <div className="mt-4 text-left"><HesitateCard orderNumber={orderNumber} /></div>}
              {want && (
                <Link
                  href={messageHref}
                  onClick={(e) => openPay(e, "message_only", messageHref)}
                  className="mt-3 block text-[0.76rem] text-ivory-dim underline underline-offset-4"
                >
                  관계 리추얼만 받기 · {priceText}
                </Link>
              )}
            </div>
            {/* 결론 카드 저장·공유 (이름·사연 없이 판정 라벨과 반응 태그만) */}
            <div className="mx-auto mt-8 max-w-[640px]">
              <ShareStoryCard
                orderNumber={orderNumber}
                stance={NOW_STANCE_LABELS[stance] ?? ""}
                tags={preview.partner_reading.modes}
                line={CONTACT_VERDICT[stance]}
              />
            </div>
          </section>
        </>
      ) : (
        <section className="mt-7 px-6">
          {/* 결제 오픈 준비 중 — 카드사 심사 완료까지 결제를 닫아 둔 상태 */}
          <div className="mx-auto max-w-[640px] rounded-2xl border border-gold-dim/35 bg-ink-soft/70 px-6 py-6 text-center">
            <p className="text-[0.66rem] tracking-[0.3em] text-thread/90">결제 오픈 준비 중</p>
            <p className="mt-3 text-[0.92rem] leading-[2] text-ivory">
              {name ? `${name}님의 다음 장은 준비되어 있어요.` : "다음 장은 준비되어 있어요."}
              <br />
              카드·간편결제 심사가 끝나는 대로 열립니다.
            </p>
            <p className="mt-3 text-[0.8rem] font-light leading-[1.95] text-ivory-dim">
              열리는 날, 입력하신 이메일로 가장 먼저 알려드릴게요.
              <br />
              {isPromoActive()
                ? `재오픈 기념 특가 ${RITUAL_PRICE_KRW.toLocaleString()}원은 ${PROMO_DEADLINE_TEXT}예요.`
                : "지금 신청하신 가격은 그대로 지켜둡니다."}
            </p>
          </div>
        </section>
      )}
      <div className="px-6">
        {/* 테스트 결제 모드 안내 (라이브 키 전환 시 컴포넌트 내부에서 끔) */}
        <DevPaymentNotice />
      </div>
      {PAYMENTS_OPEN && (
        <div className="paper">
          <PreviewPaySheet
            orderNumber={orderNumber}
            open={pay.open}
            product={pay.product}
            startCancelled={pay.cancelled}
            onClose={() => setPay((x) => ({ ...x, open: false }))}
            highlights={RECEIVE[sit].lines}
            sheetTitle={RECEIVE[sit].sheet}
          />
        </div>
      )}
      {PAYMENTS_OPEN && typeof document !== "undefined" && createPortal(
        <div
          className={`paper fixed inset-x-0 bottom-0 z-40 border-t border-gold-dim bg-ink/95 px-4 pt-3 backdrop-blur transition-transform duration-300 ${
            showSticky ? "translate-y-0" : "translate-y-full"
          }`}
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)" }}
          aria-hidden={!showSticky}
        >
          {/* 11/17 요청: 홈과 같은 누적 고객 말풍선 (실제 집계 · 100명 미만이면 숨김). .paper 안이라 글자색은 고정값 */}
          {customers >= 100 && (
            <div className={`pointer-events-none absolute inset-x-0 -top-11 flex justify-center transition-opacity duration-300 ${showSticky ? "opacity-100" : "opacity-0"}`}>
              <p className="relative rounded-full border border-[#e46b8a]/40 bg-[#1d181b]/95 px-3.5 py-1.5 text-[0.8rem] font-semibold text-[#f3ece2] shadow-[0_6px_20px_rgba(0,0,0,0.45)]">
                누적 고객{" "}
                <b className="mx-0.5 text-[1.02rem] text-[#ff8fab] [text-shadow:0_0_12px_rgba(255,143,171,0.5)]">
                  <RollingCount value={customers} />
                </b>
                명이 월화를 찾았어요
                <span aria-hidden className="absolute -bottom-[5px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b border-r border-[#e46b8a]/40 bg-[#1d181b]" />
              </p>
            </div>
          )}
          {!want && offerEndsAt && <OfferCountdown bar endsAt={offerEndsAt} after={regularPriceFor("message")} className="mx-auto mb-2 max-w-[640px]" />}
          <Link
            href={mainHref}
            tabIndex={showSticky ? 0 : -1}
            onClick={(e) => openPay(e, "sticky", mainHref)}
            className="mx-auto flex h-12 w-full max-w-[640px] items-center justify-center rounded-full border border-gold/25 bg-gradient-to-b from-burgundy to-burgundy-deep text-[0.9rem] font-semibold text-ivory active:opacity-85"
          >
            {stickyLabel}
          </Link>
          {!want && offerEndsAt ? (
            <p className="mx-auto mt-1.5 max-w-[640px] text-center text-[0.68rem] text-ivory-dim/80">
              종료 후 {regularPriceFor("message").toLocaleString()}원 · 1회 결제 · 정기결제 없음
            </p>
          ) : (
            <p className="mx-auto mt-1.5 max-w-[640px] text-center text-[0.68rem] text-ivory-dim/80">
              1회 결제 · 정기결제 없음 · {CONTENT_VIEW_DAYS}일 동안 다시 열람
            </p>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
