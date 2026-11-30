/**
 * 결제 전 무료 미리보기 생성 (서버 전용).
 *
 * v2: 실제 사연을 읽고 쓰는 AI 미리보기를 우선 시도하고,
 * 시간 초과/오류/스키마 불일치 시에는 기존 즉석 템플릿(buildInstantPreview)으로
 * 자동 대체한다. 무료 화면이 비는 일은 없다.
 * 전체 유료 결과 생성 구조는 변경하지 않는다.
 */
import { ritualSignals, type RitualSignals } from "@/lib/ritual-signals";
import "server-only";
import {
  resolveOrderPrice,
  firstOfferEndsAt,
  isFirstOfferActive,
  isPromoActive,
  FIRST_OFFER_PRICE_KRW,
  offerAnchor,
} from "@/lib/ritual-types";

/** 첫 구매가가 지금 이 주문에 적용 중이면 마감 시각, 아니면 null */
function offerEndsFor(order: {
  payment_amount: unknown;
  created_at: string;
  remind_sent_at?: string | null;
}): number | null {
  if (isPromoActive()) return null;
  const anchor = offerAnchor(order);
  if (!isFirstOfferActive(anchor)) return null;
  return resolveOrderPrice(order.payment_amount, Date.now(), anchor) === FIRST_OFFER_PRICE_KRW
    ? firstOfferEndsAt(anchor)
    : null;
}
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  PreviewSchema,
  PreviewV5Schema,
  PreviewStructSchema,
  PREVIEW_SYSTEM_PROMPT,
  buildPreviewUserPrompt,
  previewBannedMatch,
  type RitualPreview,
} from "@/lib/ritual-preview-schema";
import type { RitualOrderRow } from "@/lib/supabase/types";
import {
  BREAKUP_ELAPSED_OPTIONS,
  LAST_CONVERSATION_OPTIONS,
  RELATIONSHIP_DURATION_OPTIONS,
  optionLabel,
} from "@/lib/ritual-types";
import { HIGH_RISK_SAFETY_VALUES, BLOCKED_CONTACT_VALUES } from "@/lib/wolhwa-prompt";
import { sendOpsAlert } from "@/lib/ops-alert";

export type PreviewOutcome =
  | {
      status: "ready";
      preview: RitualPreview;
      applicantName: string;
      /** true = AI 개인화(또는 저장된 AI본), false = 즉석 템플릿 폴백 */
      generated: boolean;
      /** 이 주문의 결제 금액 (사과 쿠폰 적용 시 쿠폰가, 신청 후 72시간은 첫 구매가) */
      paymentAmount: number;
      /** 첫 구매가 마감 시각(ms) — 첫 구매가가 적용 중일 때만 */
      offerEndsAt: number | null;
      /** 결제 안내 문구를 고르기 위한 상황 구분 (사연 원문은 보내지 않음) */
      situation: PreviewSituation;
      /** 11/18: 신청서 '가장 알고 싶은 것' 코드 — 미리보기 맨 위 질문을 기기와 무관하게 고정 */
      mainWish: string;
      /** 11/20: 위협·강압 등 고위험 안전 우려 — 안전 중심 문구로 전환 (사연 원문은 보내지 않음) */
      safety: boolean;
      /** 11/30: 재회 가능성 지수·신호등·연락 검토 시점·궁합 (선택 항목으로만 계산) */
      signals: RitualSignals;
    }
  | { status: "not_found" }
  | { status: "server_error" };

/** 결제 안내용 상황 구분 — 안전·차단이 최우선, 그다음 현재 연인, 그다음 무료 결과의 방향 */
export type PreviewSituation = "boundary" | "lover" | "light" | "wait";
export function previewSituation(
  order: Pick<RitualOrderRow, "safety_concerns" | "contact_status" | "relationship_type">,
  stance: string
): PreviewSituation {
  const highRisk = (order.safety_concerns ?? []).some((v) => HIGH_RISK_SAFETY_VALUES.includes(v));
  const blocked = BLOCKED_CONTACT_VALUES.includes(order.contact_status);
  if (highRisk || blocked || stance === "hold_boundary") return "boundary";
  if (order.relationship_type === "current_lover") return "lover";
  if (stance === "light_contact") return "light";
  return "wait";
}

function clip(value: string | null | undefined, max: number): string {
  const clean = (value ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1)).trim()}…`;
}

function sentence(value: string, max = 155): string {
  return clip(value, max);
}

function emotionPhrase(value: string): string {
  const map: Record<string, string> = {
    still_love: "아직 마음이 많이 남아 있고",
    longing: "그리움이 크게 올라오고",
    regret: "후회가 오래 남아 있고",
    anger: "억울함과 화가 쉽게 가라앉지 않고",
    lonely_or_love: "그리움과 외로움이 섞여 헷갈리고",
    want_to_let_go: "붙잡고 싶은 마음과 놓고 싶은 마음이 함께 있고",
    confused: "내 마음조차 정리되지 않아 혼란스럽고",
  };
  return map[value] ?? "마음이 쉽게 정리되지 않고";
}

function painPhrase(values: string[]): string {
  const first = values[0];
  const map: Record<string, string> = {
    miss_them: "그 사람이 너무 보고 싶은 마음",
    waiting_contact: "연락을 기다리게 되는 시간",
    dont_understand_end: "왜 관계가 끝났는지 이해되지 않는 부분",
    no_apology: "제대로 풀리지 않은 사과와 서운함",
    regret_my_fault: "내가 더 잘했어야 했다는 후회",
    curious_feelings: "상대의 마음을 확인하고 싶은 마음",
    checking_sns: "자꾸 SNS나 온라인 상태를 확인하게 되는 마음",
    fear_new_person: "상대가 다른 사람을 만날까 하는 불안",
    cant_forget: "놓고 싶어도 잘 놓이지 않는 마음",
    want_restart: "다시 시작하고 싶은 마음",
    other: "말로 다 설명하기 어려운 답답함",
  };
  return map[first] ?? "끝나지 않은 마음";
}

function contactPhrase(value: string): string {
  const map: Record<string, string> = {
    in_contact: "지금도 서로 연락이 이어지고",
    occasional: "가끔씩만 연락이 이어지고",
    no_contact: "현재는 연락을 멈춘 상태이고",
    i_blocked: "지금은 내가 상대를 차단해 둔 상태이고",
    blocked_by_partner: "상대가 나를 차단한 상태이고",
    both_blocked: "서로 연락을 막아둔 상태이고",
    unknown: "현재 연락 상태가 분명하지 않고",
  };
  return map[value] ?? "현재 연락의 거리가 생겨 있고";
}

function wishQuestion(value: string): string {
  const map: Record<string, string> = {
    natural_contact: "지금 먼저 연락해도 되는지, 조금 더 기다리는 게 나은지",
    reunion: "다시 이어지기 전에 무엇이 먼저 달라져야 하는지",
    slow_recovery: "관계를 천천히 회복하려면 지금 어떤 속도가 필요한지",
    understand_my_heart: "이 마음이 사랑인지 미련인지, 무엇이 남아 있는지",
    let_go: "붙잡아야 할 마음인지 이제 정리해도 되는 마음인지",
    apology: "사과를 먼저 건네야 할지, 기다려야 할지",
    find_direction: "지금 움직일지 기다릴지, 무엇부터 정리해야 할지",
    not_sure: "지금 가장 먼저 확인해야 할 것이 무엇인지",
  };
  return map[value] ?? "지금 무엇부터 확인해야 하는지";
}

function breakupLead(order: RitualOrderRow): string {
  if (!order.breakup_elapsed) return "";
  const elapsed = optionLabel(BREAKUP_ELAPSED_OPTIONS, order.breakup_elapsed);
  return elapsed ? `헤어진 뒤 ${elapsed} 정도가 지난 지금, ` : "";
}

/* ---------- 11/18 운영자 요청 2: '왜 이렇게 판단했는지' 첫 문장에 사연 원문 인용 ----------
   사연에서 핵심 행동이나 대사 1개를 따옴표로 인용하고, 그 의미를 한 문장으로 푼다.
   짧은 AI 호출 1번(Haiku) → 검증(인용이 원문에 실제로 있는지, 단정·금지 표현 없는지) → 실패하면 규칙 기반.
   위험 사연(안전 항목)이거나 사연이 짧으면 인용하지 않고 기존처럼 선택지 기반. */
const QUOTE_MODEL = () => process.env.PREVIEW_QUOTE_MODEL?.trim() || "claude-haiku-4-5";
const QUOTE_CERTAIN_RE = /아직 (?:당신|너|님)을 (?:좋아|사랑)|반드시|확실히|틀림없|분명히 돌아|돌아올 거|다시 만나게 될|속마음은/;
const norm = (s: string) => s.replace(/[\s"“”‘’'.,!?…~]/g, "");

function ruleQuoteLine(story: string): string | null {
  const s = story.replace(/\s+/g, " ").trim();
  if (s.length < 20) return null;
  const quoted = s.match(/[‘'“"]([^‘’'“”"]{2,30})[’'”"]/);
  if (quoted) {
    return sentence(`‘${quoted[1].trim()}’라는 말을 직접 적어 주셨어요. 그 한마디가 지금 두 사람 사이의 거리를 만든 장면과 맞닿아 있을 가능성이 커요.`, 165);
  }
  return null;
}

async function storyQuoteLine(order: RitualOrderRow, highRisk: boolean): Promise<string | null> {
  const story = (order.story ?? "").replace(/\s+/g, " ").trim();
  if (highRisk || story.length < 20) return null;
  const fallback = ruleQuoteLine(story);
  /* 11/27 운영자 요청 "미리보기는 API 더 안 닳게": 사연에 따옴표로 직접 적은 말이 있으면
     그 말로 바로 인용하고 AI 는 부르지 않는다. 따옴표가 없는 사연만 짧은 AI 호출(Haiku) 1번. */
  if (fallback) return fallback;
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return fallback;
  const t0 = Date.now();
  try {
    const client = new Anthropic({ apiKey, maxRetries: 0 });
    const msg = await client.messages.create(
      {
        model: QUOTE_MODEL(),
        max_tokens: 300,
        system:
          "당신은 연애 상담 서비스 '월하연'의 안내자 월화입니다. 손님이 쓴 사연에서 지금 관계를 가장 잘 보여 주는 핵심 행동이나 대사 하나를 고르고, 그 의미를 풉니다. " +
          "규칙: quote는 사연 원문에 그대로 있는 2~30자 구절(고치지 말 것). line은 존댓말 두 문장, 합쳐 150자 이내. " +
          "첫 문장은 quote를 ‘ ’로 감싸 인용하며 '~라고 쓰셨어요' 또는 '~했다고 쓰셨어요'로 끝냅니다. " +
          "둘째 문장은 그 행동·말이 관계에 어떻게 쌓였을지를 '~일 가능성이 커요' 또는 '~에 가까워요'로 씁니다. " +
          "상대의 마음을 단정하지 않습니다(예: '상대는 아직 당신을 좋아해요' 금지). 재회나 결과를 장담하지 않습니다. 손님을 탓하지 않습니다. 점술 표현을 쓰지 않습니다.",
        messages: [
          {
            role: "user",
            content: `사연:\n${story.slice(0, 1200)}\n\nJSON으로만 답하세요: {"quote": "...", "line": "..."}`,
          },
        ],
      },
      { timeout: 9_000 }
    );
    const text = msg.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { quote?: unknown; line?: unknown };
    const quote = typeof j.quote === "string" ? j.quote.trim() : "";
    const line = typeof j.line === "string" ? j.line.replace(/\s+/g, " ").trim() : "";
    const ok =
      quote.length >= 2 &&
      quote.length <= 40 &&
      norm(story).includes(norm(quote)) &&
      norm(line).includes(norm(quote)) &&
      line.length >= 20 &&
      line.length <= 170 &&
      !QUOTE_CERTAIN_RE.test(line) &&
      !PREVIEW_BANNED_RE_TEST(line);
    console.error(`[preview] quote_${ok ? "ok" : "rejected"} ms=${Date.now() - t0}`);
    return ok ? line : fallback;
  } catch {
    console.error(`[preview] quote_failed ms=${Date.now() - t0}`);
    return fallback;
  }
}

function PREVIEW_BANNED_RE_TEST(s: string): boolean {
  return previewBannedMatch({ reasons: [s] } as unknown as RitualPreview) !== null;
}

export function buildInstantPreview(order: RitualOrderRow, quoteLine: string | null = null): RitualPreview {
  const name = clip(order.applicant_name, 18) || "당신";
  const partner = clip(order.partner_name, 18) || "그 사람";
  const emotion = emotionPhrase(order.current_emotion);
  const pain = painPhrase(order.pain_points);
  const contact = contactPhrase(order.contact_status);
  const lastTalk =
    optionLabel(LAST_CONVERSATION_OPTIONS, order.last_conversation) || "최근";
  const wish = wishQuestion(order.main_wish);
  const breakup = breakupLead(order);

  const highRisk = order.safety_concerns.some((v) =>
    HIGH_RISK_SAFETY_VALUES.includes(v)
  );

  const memory = clip(order.last_conversation_memory, 40);
  /* 10/31: API 없이도 손님이 쓴 답을 빠짐없이 반영 — 직접 쓴 사연 첫 문장·바라는 한 문장·관계 기간 */
  const storyFirst = clip(((order.story ?? "").split(/(?<=[.!?。…])\s+|\n/)[0] ?? "").replace(/["“”]/g, "").replace(/[.!?。…]+$/, ""), 38);
  const wishSent = clip((order.wish_sentence ?? "").replace(/["“”]/g, ""), 40);
  const durationLabel =
    order.relationship_duration && order.relationship_duration !== "never_official"
      ? optionLabel(RELATIONSHIP_DURATION_OPTIONS, order.relationship_duration)
      : "";

  const line1 = sentence(
    `${name}님, 지금 ${partner}님을 향한 이 마음이 얼마나 큰지부터 알아요. ${breakup}${emotion} ${pain}이 하루를 채우고 있을 거예요.`
  );

  const line2 = memory
    ? sentence(
        `${partner}님과 ${contact}, “${memory}”가 아직 마음에 남아 있다는 점을 함께 봐야 해요.`
      )
    : sentence(
        `${partner}님과 ${contact} 마지막 대화가 ${lastTalk}였다는 점을 보면, 지금은 연락의 타이밍보다 반복된 흐름을 먼저 보는 게 중요해 보여요.`
      );

  const line3 = highRisk
    ? sentence(
        `월화는 지금 재회 가능성보다 ${name}님이 안전한 거리와 경계를 지키면서 이 관계를 바라볼 수 있는지부터 먼저 보고 있어요.`
      )
    : sentence(
        `잊으라고 하지 않을게요. 대신 그 마음을 망치지 않는 순서를, ${wish}부터 같이 볼게요.`
      );

  const letter1 = sentence(
    `${name}님, 지금 ${partner}님을 떠올릴 때 가장 먼저 올라오는 건 ${pain}인 것 같아요.`,
    195
  );
  const letter2 = memory
    ? sentence(
        `특히 마지막 대화에서 마음에 남은 “${memory}” 때문에, 끝난 장면을 마음속에서 계속 다시 확인하고 있을 수 있어요.`,
        195
      )
    : storyFirst
    ? sentence(
        `“${storyFirst}”라고 적어 주신 그 장면이, 지금도 ${name}님의 하루 가운데에 머물러 있는 것 같아요.`,
        195
      )
    : sentence(
        `${contact} 마지막 대화가 ${lastTalk}였다는 점까지 놓고 보면, 지금은 답을 서두르기보다 두 사람 사이의 거리와 반복을 먼저 봐야 해요.`,
        195
      );
  const letter3 = highRisk
    ? sentence(
        `그래서 전체 결과에서는 상대의 반응보다 ${name}님의 안전과 경계를 먼저 지키는 방향에서 다음 선택을 이어서 볼게요.`,
        195
      )
    : wishSent
    ? sentence(
        `“${wishSent}”라는 바람을 그냥 지나치지 않을게요. 전체 결과에서는 ${wish}부터 ${name}님의 실제 상황에 맞춰 이어서 볼게요.`,
        195
      )
    : sentence(
        `그래서 전체 결과에서는 ${wish}부터 ${name}님의 실제 상황에 맞춰 이어서 볼게요.`,
        195
      );

  /* ---------- A~D: 연락 상태·경과 기반 기본 분석 (AI 실패 시에만 노출) ---------- */
  const blockedByPartner = ["blocked_by_partner", "both_blocked"].includes(
    order.contact_status
  );
  const early = ["within_1w", "within_1m"].includes(order.breakup_elapsed ?? "");

  const STATE: Record<string, { label: string; text: string }> = {
    in_contact: {
      label: "연락은 닿지만 방향이 멈춘 상태",
      text: `${partner}님과 연락은 이어지고 있지만, 두 사람 모두 이 관계를 어디로 가져갈지는 말하지 않고 있어요. 대화가 끊기지 않는다는 건 문이 닫히지 않았다는 뜻이고, 동시에 지금의 편안함이 깨질까 봐 서로 조심하고 있다는 뜻이기도 해요.`,
    },
    occasional: {
      label: "가끔 닿지만 거리가 정해지지 않은 사이",
      text: `가끔 이어지는 연락은 완전히 끊어낼 마음도, 다시 가까워질 준비도 아직 정해지지 않았을 때 자주 나타나는 모습이에요. 지금은 한 번의 연락이 관계의 온도를 크게 바꿀 수 있는 민감한 구간이에요.`,
    },
    no_contact: {
      label: "연락이 멈춘 채 숨을 고르는 휴지기",
      text: `지금은 두 사람 사이의 연락이 멈춰 있어요. 이 시기는 끝이라기보다, 각자 이별을 소화하는 속도가 달라서 생기는 공백인 경우가 많아요. 이 공백을 어떻게 보내느냐가 다음 연락의 무게를 정해요.`,
    },
    i_blocked: {
      label: "내가 문을 닫아 둔 상태",
      text: `${name}님이 먼저 연락을 막아 둔 상태예요. 스스로를 지키기 위해 필요했던 선택이었을 수 있어요. 지금은 그 문을 언제, 왜 다시 열고 싶은지부터 분명히 하는 게 먼저예요.`,
    },
    blocked_by_partner: {
      label: "상대가 거리를 분명히 한 상태",
      text: `${partner}님이 연락을 막아 둔 상태예요. 지금 이 거리는 존중해야 할 의사표시예요. 그렇다고 ${name}님의 마음이 틀렸다는 뜻은 아니에요. 지금은 연락보다 ${name}님 쪽의 시간을 지키는 것이 가장 중요한 단계예요.`,
    },
    both_blocked: {
      label: "서로 문을 닫아 둔 상태",
      text: `두 사람 모두 연락을 막아 둔 상태예요. 감정이 크게 부딪힌 뒤 서로를 지키려고 거리를 만든 경우가 많아요. 지금은 이 거리를 억지로 좁히기보다, 각자 가라앉을 시간이 필요한 구간이에요.`,
    },
  };
  /* 관계 유형별 한 문장 — 헤어진 연인이 아닌 경우 같은 연락 상태라도 읽는 법이 다르다 */
  const REL_NOTE: Record<string, string> = {
    current_lover: ` 지금은 헤어진 게 아니라 함께인 관계라서, 서운함을 쌓아 두기보다 말하는 순서를 바꾸는 게 핵심이에요.`,
    getting_to_know: ` 아직 관계의 이름이 정해지기 전이라, 마음을 확인받기보다 편안함을 쌓는 쪽이 다음 걸음을 만들어요.`,
    one_sided: ` 짝사랑은 상대의 작은 반응에 의미를 크게 싣기 쉬워요. 지금은 내 마음의 속도와 상대의 속도를 구분해 보는 게 먼저예요.`,
    ambiguous: ` 애매한 사이는 정의를 서두를수록 오히려 멀어지기 쉬워요. 지금의 거리에서 무엇이 편안했는지부터 봐야 해요.`,
    lost_contact: ` 연락이 끊긴 관계는 다시 닿는 첫 문장의 무게가 커요. 오랜 공백을 부담 없이 넘는 방식이 필요해요.`,
  };
  const relNote = REL_NOTE[order.relationship_type] ?? "";
  const baseState =
    STATE[order.contact_status] ?? {
      label: "연락의 거리가 아직 분명하지 않은 상태",
      text: `지금 두 사람 사이의 연락 상태가 분명하지 않아요. 이럴 때는 상대의 작은 반응 하나에 하루가 흔들리기 쉬워요. 먼저 지금의 거리를 있는 그대로 보는 것부터 시작해요.`,
    };
  const baseText =
    order.relationship_type === "ex_lover" ? baseState.text : baseState.text.replace("이별을 소화하는", "마음을 정리하는");
  const state = { label: baseState.label, text: `${baseText}${relNote}` };

  const MODES: Record<string, RitualPreview["partner_reading"]["modes"]> = {
    in_contact: ["익숙함", "미련"],
    occasional: ["미련", "부담"],
    no_contact: ["거리두기", "부담"],
    i_blocked: ["거리두기"],
    blocked_by_partner: ["방어"],
    both_blocked: ["방어", "감정소진"],
  };
  const modes = MODES[order.contact_status] ?? ["거리두기"];
  const readingText = blockedByPartner
    ? `차단은 대개 "더 이상 흔들리고 싶지 않다"는 방어로 읽혀요. 마음이 전혀 없어서라기보다, 지금은 감정을 다룰 여력이 없다는 신호일 때가 많아요. 그래서 지금 ${name}님에게 필요한 건 그 벽을 넘는 방법이 아니라, 그 벽을 존중하면서 ${name}님의 하루를 지키는 방법이에요.`
    : `${partner}님의 지금 모습은 '마음이 있다, 없다'로 가르기보다 ${modes.join("·")}의 결로 읽는 편이 정확해요. 이런 결의 반응은 한쪽이 다가갈수록 더 조심스러워지기 쉬워요. 그래서 지금 ${name}님에게 필요한 건 상대의 마음을 확인하는 일이 아니라, 다음 연락이 부담이 아닌 반가움이 되게 만드는 순서예요.`;

  const cautionPool: RitualPreview["cautions"] = [
    {
      action: "새벽이나 술 마신 날 보내는 장문 카톡",
      why: "마음은 진심이어도, 감정이 가장 높을 때의 문장은 상대에게 '부담'으로 먼저 도착하기 쉬워요.",
    },
    {
      action: "스토리나 프로필을 보고 바로 반응하기",
      why: "작은 반응 하나에 의미를 붙여 움직이면, 관계의 속도를 상대가 아니라 내 불안이 정하게 돼요.",
    },
    {
      action: "“우리 무슨 사이야?”처럼 관계를 확인받는 질문",
      why: "답을 요구하는 질문은 상대를 방어하게 만들고, 겨우 이어진 대화를 닫게 만들기 쉬워요.",
    },
  ];
  if (order.pain_points.includes("waiting_contact")) {
    cautionPool[2] = {
      action: "답이 없을 때 이어서 보내는 두 번째 메시지",
      why: "재촉하는 연락은 기다림을 줄여주지 않고, 상대가 답할 여유만 줄여요.",
    };
  }

  const stance: RitualPreview["now_plan"]["stance"] =
    blockedByPartner || highRisk
      ? "hold_boundary"
      : order.contact_status === "in_contact" && !early
      ? "light_contact"
      : "wait";
  const period = stance === "light_contact" ? "이번 주 안에 한 번" : early ? "앞으로 2~3주" : "앞으로 1~2주";
  const nowPlan: RitualPreview["now_plan"] =
    stance === "hold_boundary"
      ? {
          stance,
          period: "지금부터",
          why: `지금은 거리를 좁히려 할수록 상대의 방어가 더 단단해지기 쉬운 시기예요. ${name}님이 할 수 있는 가장 좋은 일은 이 거리를 존중하면서 흔들리는 하루를 붙잡는 거예요.`,
          watch: [
            "상대의 SNS를 확인하는 횟수가 줄고 있는지",
            "연락하고 싶은 충동이 올 때 멈출 수 있는지",
          ],
          decide_rule: `상대가 스스로 거리를 풀고 먼저 연락해 오기 전까지는 ${name}님 쪽에서 문을 두드리지 않는 것, 그것이 지금 지킬 기준이에요.`,
        }
      : stance === "light_contact"
      ? {
          stance,
          period,
          why: `연락이 이어지고 있는 지금은 '더 많이'보다 '더 가볍게'가 중요해요. 대화의 양을 늘리기보다, ${partner}님이 편하게 답할 수 있는 한 줄을 고르는 게 관계를 앞으로 움직여요.`,
          watch: [
            `${partner}님이 먼저 대화를 여는 날이 있는지`,
            "대화가 끝날 때 내 마음이 불안한지, 편안한지",
          ],
          decide_rule: "상대가 먼저 말을 거는 흐름이 한두 번 이어진다면, 짧은 만남을 가볍게 제안해도 되는 시점이에요.",
        }
      : {
          stance,
          period,
          why: `지금 먼저 움직이면 답이 없을 때 ${name}님 마음이 더 흔들리기 쉬워요. 이 기간은 멈춰 있는 시간이 아니라, 다음 연락이 가볍게 도착할 수 있도록 ${name}님의 마음을 먼저 단단하게 만드는 시간이에요.`,
          watch: [
            "상대 쪽에서 스토리 반응·안부 같은 작은 신호가 오는지",
            "답이 없어도 하루가 무너지지 않는지",
          ],
          decide_rule: "이 기간이 지나고, 답이 오지 않아도 괜찮다고 스스로 말할 수 있다면 짧은 안부 한 줄을 보내도 되는 시점이에요.",
        };

  const love100 = [
    `지금 ${partner}님이 ${name}님에게 100처럼 느껴지는 건 이상한 일이 아니에요.`,
    "월하연은 사람에게 누군가를 아끼고 사랑하는 마음의 총량이 있다고 봐요. 큰 관계 하나가 끊어지면, 사람은 떠났는데 그 사람에게 향하던 관심과 습관은 갈 곳을 잃어요.",
    `그래서 지금의 100 안에는 사랑과 함께, 매일의 습관이나 함께 그리던 미래를 잃은 마음도 섞여 있을 수 있어요.`,
    "이걸 나눠 본다고 재회를 포기하라는 뜻은 아니에요. 정말 다시 만나고 싶다면, 외로움 때문에 움직이는 것과 관계를 다시 만들기 위해 움직이는 것을 구분해야 해요.",
  ];

  /* ---------- v5: 판정 카드 · 근거 · 감정 연결 (AI 실패 시 기본값) ---------- */
  const boundary = stance === "hold_boundary";
  const lover = order.relationship_type === "current_lover";
  const risk = boundary
    ? "우회해서 연락하기"
    : order.pain_points.includes("checking_sns")
      ? "SNS 보고 즉흥 연락"
      : order.pain_points.includes("waiting_contact")
        ? "답을 재촉하는 연락"
        : "감정 섞인 장문 메시지";
  const need = boundary
    ? "거리 존중하며 내 하루 지키기"
    : stance === "light_contact"
      ? "가볍게 답할 수 있는 거리"
      : "상대의 피로부터 낮추기";
  const CONTACT_FACT: Record<string, string> = {
    in_contact: "지금도 연락은 이어지고 있어요",
    occasional: "지금은 가끔만 연락이 닿아요",
    no_contact: "지금은 연락이 멈춘 상태예요",
    i_blocked: `지금은 ${name}님이 연락을 막아 둔 상태예요`,
    blocked_by_partner: `${partner}님이 연락을 막아 둔 상태예요`,
    both_blocked: "서로 연락을 막아 둔 상태예요",
  };
  const contactFact = CONTACT_FACT[order.contact_status] ?? "지금 연락 상태는 분명하지 않아요";
  const elapsedFact = order.breakup_elapsed
    ? `헤어진 지 ${optionLabel(BREAKUP_ELAPSED_OPTIONS, order.breakup_elapsed)}, `
    : "";
  const talkFact =
    order.last_conversation === "never_personal"
      ? "아직 개인적인 대화는 나눈 적이 없고"
      : `마지막 대화 시점은 ‘${lastTalk}’이고`;
  const durationFact = durationLabel ? `${durationLabel} 함께한 사이이고, ` : "";
  const reasonsBase = [
    sentence(`${durationFact}${elapsedFact}${talkFact} ${contactFact}.`, 165),
    boundary
      ? sentence(`지금 ${partner}님 쪽은 대화를 이어갈 여유보다 거리를 지키려는 마음이 더 커 보여요.`, 165)
      : sentence(`이 흐름은 마음이 완전히 사라졌다기보다, 대화를 다시 시작하는 것 자체에 부담을 느끼는 쪽에 가까워요.`, 165),
    sentence(`지금 감정을 더 설명하거나 답을 요구하면, ${partner}님은 관계보다 압박감을 먼저 느낄 수 있어요.`, 165),
  ];
  /* 사연 인용이 있으면 맨 앞에 (최대 3문장 유지) */
  const reasons = quoteLine ? [quoteLine, reasonsBase[0], reasonsBase[1]] : reasonsBase;
  const bridge = boundary
    ? [
        "아무것도 하지 않는 지금이 가장 답답할 수 있어요.",
        `하지만 지금은 거리를 좁히는 것보다, ${name}님의 하루가 흔들리지 않는 게 먼저예요.`,
        "문제는 기다릴지 말지가 아니라, 얼마나 거리를 지키고 흔들릴 때 무엇을 하느냐예요.",
      ]
    : lover
      ? [
          "지금 아무 말도 하지 않는 게 가장 답답할 수 있어요.",
          "하지만 대화가 다시 열리려면, 서운함을 설명하기보다 상대가 느끼는 부담을 먼저 낮추는 시간이 필요해요.",
          "문제는 말할지 말지가 아니라, 언제 어떤 말로 다시 이야기를 꺼내느냐예요.",
        ]
      : [
          "지금 아무것도 하지 않는 것이 가장 답답할 수 있어요.",
          "하지만 관계가 다시 움직이려면, 연락보다 먼저 상대가 느끼는 감정의 압박을 낮추는 시간이 필요해요.",
          "문제는 기다릴지 말지가 아니라, 얼마나 기다리고 어떤 말로 다시 시작하느냐예요.",
        ];

  const preview: RitualPreview = {
    verdict: { risk, need },
    reasons,
    bridge,
    intro_lines: [line1, line2, line3],
    preview_letter_excerpt: [letter1, letter2, letter3],
    relationship_state: state,
    partner_reading: { modes, text: sentence(readingText, 415) },
    cautions: cautionPool,
    now_plan: nowPlan,
    love100,
    cta_lead_text: sentence(
      highRisk || blockedByPartner
        ? `${name}님에게 지금 가장 필요한 건 상대의 반응을 재촉하는 일이 아니라, 거리를 존중하면서 흔들리는 하루를 지키는 일이에요. 전체 결과에서는 관계가 여기까지 온 원인, 지금 지켜야 할 기준, 개인 리추얼과 24시간·7일·21일 가이드가 이어집니다.`
        : `월화가 하나는 분명히 말씀드렸어요. 지금은 마음의 크기보다 움직이는 순서가 더 중요하다는 것. 남은 건 ${wish}예요. 전체 결과에서는 연락 타이밍과 방식, 첫 메시지 방향, 상대 반응별 대응, 관계가 깨진 원인과 반복되지 않기 위한 조건까지 이어집니다.`,
      415
    ),
  };

  return PreviewSchema.parse(preview);
}

/* ---------- AI 미리보기 (실패 시 null → 즉석 템플릿 폴백) ---------- */

/* 실측: 성공 시 보통 15~28초, 사연이 길면 25초를 넘기기도 한다 (9/26 실측
   1차 시도 25초 초과 → 템플릿 폴백 노출). 미리보기는 결제 직전 핵심 화면이라
   템플릿 노출을 최소화해야 하므로 여유를 크게 둔다 (route maxDuration 60초). */
const PREVIEW_AI_TIMEOUT_MS = 50_000;
const PREVIEW_AI_MAX_TOKENS = 3000;
/* 한 요청 안에서 AI 미리보기에 쓸 수 있는 전체 시간 (route maxDuration 120초 안에서 여유) —
   10/1~10/6 실측: 사연이 긴 손님(중앙값 268자)일수록 한 조각이 실패해 템플릿이 노출됐다(23/68건).
   실패한 조각만 한 번 더 쓰게 해서 템플릿 노출을 줄인다. */
const PREVIEW_BUDGET_MS = 100_000;

function getPreviewModelId(): string {
  /* 무료 분석은 결제 전환의 핵심 — 문장 정확도를 위해 Sonnet 기본 (운영자 선택 9/30) */
  return process.env.PREVIEW_ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-6";
}

/* 네 조각을 병렬로 생성 — Sonnet 단일 호출 44~49초 → 2분할 39초 → 4분할 목표 20초대 */
const PARTS = [
  { label: "a1", keys: ["intro_lines", "preview_letter_excerpt"] },
  { label: "a2", keys: ["verdict", "reasons", "bridge"] },
  { label: "b1", keys: ["relationship_state", "partner_reading"] },
  { label: "b2", keys: ["cautions", "now_plan"] },
] as const;

function partSchema(keys: readonly string[]) {
  const mask = Object.fromEntries(keys.map((k) => [k, true])) as Record<string, true>;
  return PreviewStructSchema.pick(mask as never);
}

async function callPart(
  client: Anthropic,
  order: RitualOrderRow,
  keys: readonly string[],
  label: string,
  timeoutMs: number = PREVIEW_AI_TIMEOUT_MS,
  retry = false
): Promise<Record<string, unknown> | null> {
  const t0 = Date.now();
  const retryNote = retry
    ? "\n\n[중요] 직전 작성이 길이·형식 문제로 실패했습니다. 모든 규칙을 지키면서 각 항목을 더 짧고 간결하게 작성합니다."
    : "";
  try {
    const message = await client.messages.create(
      {
        model: getPreviewModelId(),
        max_tokens: PREVIEW_AI_MAX_TOKENS,
        system: PREVIEW_SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: `${buildPreviewUserPrompt(order)}\n\n[이번 요청의 출력 범위]\n이번에는 다음 항목만 작성합니다: ${keys.join(", ")}. 나머지 항목은 다른 요청에서 작성되므로 쓰지 않습니다. 모든 규칙은 그대로 지킵니다.${retryNote}`,
          },
        ],
        output_config: { format: zodOutputFormat(partSchema(keys)) },
      },
      { timeout: timeoutMs }
    );
    if (message.stop_reason === "max_tokens" || message.stop_reason === "refusal") {
      console.error(`[preview] ai_${label}_stop=${message.stop_reason} ms=${Date.now() - t0}`);
      return null;
    }
    const text = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    console.error(`[preview] ai_${label}_ms=${Date.now() - t0}`);
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    console.error(`[preview] ai_${label}_failed ms=${Date.now() - t0}`);
    return null;
  }
}

async function buildAiPreview(
  order: RitualOrderRow
): Promise<RitualPreview | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;

  const t0 = Date.now();
  const client = new Anthropic({ apiKey, maxRetries: 0 });
  const got: Record<string, Record<string, unknown> | null> = {};
  let todo: string[] = PARTS.map((p) => p.label);
  for (let round = 0; round < 2 && todo.length; round++) {
    const left = PREVIEW_BUDGET_MS - (Date.now() - t0);
    if (round > 0 && left < 15_000) break;
    const timeout = Math.min(PREVIEW_AI_TIMEOUT_MS, left - 3_000);
    const results = await Promise.all(
      PARTS.filter((p) => todo.includes(p.label)).map(
        async (p) => [p.label, await callPart(client, order, p.keys, p.label, timeout, round > 0)] as const
      )
    );
    for (const [label, r] of results) got[label] = r;
    todo = PARTS.filter((p) => !got[p.label]).map((p) => p.label);
    if (todo.length) {
      console.error(`[preview] ai_round${round}_missing=${todo.join("+")} ms=${Date.now() - t0}`);
      continue;
    }
    const parsed = PreviewV5Schema.safeParse(Object.assign({}, ...PARTS.map((p) => got[p.label])));
    if (!parsed.success) {
      const bad = new Set(parsed.error.issues.map((i) => String(i.path[0])));
      const paths = parsed.error.issues
        .slice(0, 4)
        .map((i) => `${i.path.join(".")}:${i.code}`)
        .join(",");
      console.error(`[preview] ai_schema_invalid ms=${Date.now() - t0} ${paths}`);
      todo = PARTS.filter((p) => p.keys.some((k) => bad.has(k))).map((p) => p.label);
      if (!todo.length) todo = PARTS.map((p) => p.label);
      for (const l of todo) got[l] = null;
      continue;
    }
    const banned = previewBannedMatch(parsed.data);
    if (banned) {
      console.error(`[preview] ai_banned_phrase ms=${Date.now() - t0} hit=${banned}`);
      todo = PARTS.map((p) => p.label);
      for (const l of todo) got[l] = null;
      continue;
    }
    console.error(`[preview] ai_ok round=${round} ms=${Date.now() - t0}`);
    return parsed.data;
  }
  console.error(`[preview] ai_failed ms=${Date.now() - t0}`);
  return null;
}

export async function getOrCreatePreview(
  orderNumber: string,
  submissionId: string | null,
  tokenAuthorized = false,
  continueAuthorized = false
): Promise<PreviewOutcome> {
  try {
    const supabase = getSupabaseAdmin();

    const res = await supabase
      .from("ritual_orders")
      .select("*")
      .eq("order_number", orderNumber)
      .maybeSingle();

    if (res.error || !res.data) return { status: "not_found" };

    const order = res.data as RitualOrderRow & {
      id: string;
      submission_id: string | null;
    };

    if (
      !tokenAuthorized &&
      !continueAuthorized &&
      (!submissionId ||
        !order.submission_id ||
        order.submission_id !== submissionId)
    ) {
      return { status: "not_found" };
    }

    if (continueAuthorized && order.payment_status !== "pending") {
      return { status: "not_found" };
    }

    /* 이미 정상 preview가 있으면 즉시 재사용 */
    if (order.preview_content) {
      const cached = PreviewSchema.safeParse(order.preview_content);
      if (cached.success) {
        /* 11/19: 11/18 이전에 만들어진 미리보기엔 사연 인용이 없다 — 최근 7일 결제 전 주문이면 한 번 채워 저장 */
        let pv = cached.data;
        const quoted = /^[‘'“"]/.test((pv.reasons?.[0] ?? "").trim());
        const recent = Date.now() - Date.parse(order.created_at) < 7 * 24 * 3600 * 1000;
        /* 11/27 "API 덜 닳게": 11/18 이후 미리보기는 이미 인용 단계를 거쳤다(인용할 말이 없던 사연 포함).
           예전엔 그런 사연이면 미리보기를 열 때마다 AI 를 다시 불렀음 → 11/18 이전에 만든 것만 한 번 채움 */
        const madeBeforeQuote =
          Date.parse(order.preview_generated_at ?? order.created_at) < Date.parse("2026-11-18T00:00:00+09:00");
        if (!quoted && recent && madeBeforeQuote && order.payment_status === "pending" && (order.story ?? "").trim().length >= 20) {
          const line = await storyQuoteLine(order, (order.safety_concerns ?? []).some((v) => HIGH_RISK_SAFETY_VALUES.includes(v)));
          if (line) {
            const base = pv.reasons && pv.reasons.length ? pv.reasons : [];
            const next = { ...pv, reasons: [line, ...base].slice(0, 3) };
            const ok = PreviewSchema.safeParse(next);
            if (ok.success) {
              pv = ok.data;
              const up = await supabase.from("ritual_orders").update({ preview_content: pv }).eq("id", order.id);
              if (up.error) console.error(`[preview] quote_backfill_save_failed code=${up.error.code}`);
            }
          }
        }
        return {
          status: "ready",
          preview: pv,
          applicantName: order.applicant_name,
          paymentAmount: resolveOrderPrice(order.payment_amount, Date.now(), offerAnchor(order)),
          offerEndsAt: offerEndsFor(order),
          situation: previewSituation(order, pv.now_plan.stance),
          signals: ritualSignals(order, (order.safety_concerns ?? []).some((v) => HIGH_RISK_SAFETY_VALUES.includes(v)), order.order_number),
          mainWish: order.main_wish ?? "",
          safety: (order.safety_concerns ?? []).some((v) => HIGH_RISK_SAFETY_VALUES.includes(v)),
          generated: true,
        };
      }
    }

    /* AI 미리보기 우선 — 실패/초과 시 즉석 템플릿으로 자동 대체.
       템플릿 폴백은 저장하지 않는다: 저장하면 그 주문은 영원히 템플릿에
       갇히므로, 폴백은 화면만 채우고 다음 방문에서 AI를 다시 시도한다. */
    /* 10/31: 미리보기 API 비용 절감 — PREVIEW_MODE=template(기본)이면 API 없이 즉석 분석으로 만들고 저장.
       PREVIEW_MODE=ai 로 바꾸면 예전처럼 AI 미리보기 (모델은 PREVIEW_ANTHROPIC_MODEL, 예: claude-haiku-4-5 로 비용 절감 가능).
       유료 전체 결과 생성은 이 설정과 무관하게 그대로 AI 를 쓴다. */
    const useAi = (process.env.PREVIEW_MODE ?? "template").trim().toLowerCase() === "ai";
    const ai = useAi ? await buildAiPreview(order) : null;
    const preview =
      ai ??
      buildInstantPreview(
        order,
        await storyQuoteLine(order, (order.safety_concerns ?? []).some((v) => HIGH_RISK_SAFETY_VALUES.includes(v)))
      );

    if (ai || !useAi) {
      const save = await supabase
        .from("ritual_orders")
        .update({
          preview_content: preview,
          preview_generated_at: new Date().toISOString(),
        })
        .eq("id", order.id);

      if (save.error) {
        /* 저장 실패가 무료 화면을 막으면 안 된다. 현재 preview는 그대로 반환한다. */
        console.error(`[preview] ai_save_failed code=${save.error.code}`);
      }
    }

    return {
      status: "ready",
      preview,
      applicantName: order.applicant_name,
          paymentAmount: resolveOrderPrice(order.payment_amount, Date.now(), offerAnchor(order)),
          offerEndsAt: offerEndsFor(order),
      situation: previewSituation(order, preview.now_plan.stance),
      signals: ritualSignals(order, (order.safety_concerns ?? []).some((v) => HIGH_RISK_SAFETY_VALUES.includes(v)), order.order_number),
      mainWish: order.main_wish ?? "",
      safety: (order.safety_concerns ?? []).some((v) => HIGH_RISK_SAFETY_VALUES.includes(v)),
      generated: ai !== null || !useAi,
    };
  } catch (e) {
    console.error(
      `[preview] instant_server_error type=${
        e instanceof Error ? e.name : "unknown"
      }`
    );
    await sendOpsAlert("preview_error", {
      code: `instant_${e instanceof Error ? e.name : "unknown"}`,
    });
    return { status: "server_error" };
  }
}
