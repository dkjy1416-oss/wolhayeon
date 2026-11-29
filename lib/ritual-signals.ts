/**
 * 11/30 운영자 요청 A-1~4: 재회 미리보기 '판단해 주는' 숫자들.
 * 사연 입력값(선택 항목)만으로 계산 — AI 호출 없음, 같은 주문은 언제 열어도 같은 값.
 * 장담하는 수치가 아니라 '입력한 상황을 정리한 지수'로만 표시한다.
 */
export type SignalLight = "green" | "yellow" | "red";
export type RitualSignals = {
  index: number; // 0~100
  indexLabel: string; // "재회 가능성 지수" 등
  reasons: { sign: "+" | "-"; text: string }[]; // 최대 3줄
  light: SignalLight;
  lightTitle: string;
  action: string;
  window: { fromMonth: number; fromDay: number; toMonth: number; toDay: number } | null;
  firstLine: string;
  firstLineNote: string;
  compat: { score: number; line: string } | null;
};

type Row = {
  relationship_type?: string | null;
  breakup_elapsed?: string | null;
  breakup_initiator?: string | null;
  last_conversation?: string | null;
  contact_status?: string | null;
  partner_new_relationship?: string | null;
  applicant_birth_year?: number | null;
  partner_birth_year?: number | null;
  created_at?: string | null;
};

const T = {
  elapsed: {
    within_1w: [-6, "헤어진 지 1주가 안 돼 감정이 아직 뜨거운 시기예요"],
    within_1m: [0, ""],
    "1_3m": [8, "1~3개월, 서로 정리할 시간이 어느 정도 지났어요"],
    "3_6m": [6, "3~6개월, 감정이 가라앉고 다시 볼 여유가 생기는 때예요"],
    "6m_1y": [-2, ""],
    over_1y: [-8, "1년 넘게 지나 각자의 생활이 굳어졌을 수 있어요"],
  },
  initiator: {
    me: [8, "내가 끝낸 관계라 다시 말을 꺼낼 여지가 상대적으로 있어요"],
    partner: [-8, "상대가 먼저 끝냈다면 그 사람의 결정을 먼저 존중해야 해요"],
    mutual: [2, ""],
    faded: [4, "분명한 이별 없이 멀어져 다시 닿을 틈이 남아 있어요"],
  },
  contact: {
    in_contact: [15, "지금도 연락을 주고받고 있어요"],
    occasional: [10, "가끔이라도 연락이 이어지고 있어요"],
    no_contact: [-4, "지금은 연락이 멈춰 있어요"],
    i_blocked: [-6, "내가 차단한 상태라 먼저 내 마음 정리가 필요해요"],
    blocked_by_partner: [-24, "상대가 차단한 상태는 '지금은 닿고 싶지 않다'는 신호일 수 있어요"],
    both_blocked: [-18, "서로 차단한 상태라 지금 연락은 부담이 커요"],
    unknown: [0, ""],
  },
  last: {
    today_yesterday: [6, "마지막 대화가 최근(오늘·어제)이에요"],
    within_1w: [5, "마지막 대화가 1주 안이에요"],
    within_1m: [2, ""],
    "1_3m": [0, ""],
    "3_6m": [-3, ""],
    over_6m: [-6, "마지막 대화가 6개월도 더 지났어요"],
  },
  newRel: {
    none_known: [6, "그 사람에게 새 사람은 없는 것으로 알고 있어요"],
    has_partner: [-18, "그 사람에게 새 사람이 있다면 지금 다가가는 건 조심스러워요"],
    unknown: [0, ""],
  },
} as Record<string, Record<string, [number, string]>>;

const pick = (tab: string, v?: string | null): [number, string] => (v && T[tab][v]) || [0, ""];

/* 같은 주문이면 같은 값 (날짜·궁합 흔들림 방지) */
function seed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h);
}

const ZODIAC = ["원숭이", "닭", "개", "돼지", "쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양"];
function compatOf(a?: number | null, b?: number | null, key = ""): RitualSignals["compat"] {
  if (!a || !b || a < 1930 || b < 1930) return null;
  const za = a % 12;
  const zb = b % 12;
  const d = (za - zb + 12) % 12;
  /* 삼합(4칸 차) +, 육합(합 1·13 계열) +, 충(6칸 차) − — 재미용 */
  let base = 68;
  let line = `${ZODIAC[za]}띠와 ${ZODIAC[zb]}띠, 서로 다른 속도를 맞춰 가는 사이예요.`;
  if (d === 4 || d === 8) {
    base = 84;
    line = `${ZODIAC[za]}띠와 ${ZODIAC[zb]}띠는 서로 밀어 주는 기운이에요. 말이 잘 통할 때 크게 가까워져요.`;
  } else if (d === 6) {
    base = 56;
    line = `${ZODIAC[za]}띠와 ${ZODIAC[zb]}띠는 부딪히면 크게 부딪혀요. 대신 화해한 뒤가 더 단단해지는 사이예요.`;
  } else if (d === 0) {
    base = 74;
    line = `같은 ${ZODIAC[za]}띠, 닮아서 편하지만 고집도 닮았어요.`;
  } else if ((za + zb) % 12 === 1 || (za + zb) % 12 === 13 % 12) {
    base = 80;
    line = `${ZODIAC[za]}띠와 ${ZODIAC[zb]}띠는 서로의 빈자리를 채워 주는 짝이에요.`;
  }
  return { score: Math.min(97, base + (seed(`c${a}${b}${key}`) % 9)), line };
}

const LIGHT: Record<SignalLight, { title: string; action: string }> = {
  green: { title: "지금 연락 검토 가능", action: "오늘은 질문 없는 안부 한 줄만 보내고, 답을 재촉하지 않기" },
  yellow: { title: "조건이 맞으면 검토", action: "이번 주는 먼저 보내지 말고, 내 감정이 가라앉았는지부터 체크하기" },
  red: { title: "지금은 정리 먼저", action: "연락보다 나를 지키는 게 먼저예요. 오늘은 대화방 알림부터 끄기" },
};

export function ritualSignals(o: Row, safety: boolean, key = ""): RitualSignals {
  const ex = !o.relationship_type || o.relationship_type === "ex_lover" || o.relationship_type === "lost_contact";
  const parts: [number, string][] = [
    pick("elapsed", o.breakup_elapsed),
    pick("initiator", o.breakup_initiator),
    pick("contact", o.contact_status),
    pick("last", o.last_conversation),
    pick("newRel", o.partner_new_relationship),
  ];
  if (o.relationship_type === "current_lover") parts.push([10, "지금도 연인 관계가 이어지고 있어요"]);
  const index = Math.max(8, Math.min(92, 50 + parts.reduce((s, [d]) => s + d, 0)));
  const reasons = parts
    .filter(([d, t]) => d !== 0 && t)
    .sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))
    .slice(0, 3)
    .map(([d, t]) => ({ sign: (d > 0 ? "+" : "-") as "+" | "-", text: t }));

  const hardStop =
    safety || ["blocked_by_partner", "both_blocked"].includes(o.contact_status ?? "") || o.partner_new_relationship === "has_partner";
  const light: SignalLight = hardStop ? "red" : index >= 62 ? "green" : index >= 42 ? "yellow" : "red";

  /* 연락 검토 시점 — 신청일 기준 (같은 주문은 같은 날짜) */
  const anchor = Date.parse(o.created_at ?? "") || Date.now();
  const off = { green: [3, 8], yellow: [10, 16], red: [21, 28] }[light];
  const jitter = seed(`w${key}`) % 3;
  const kst = (t: number) => new Date(t + 9 * 3600 * 1000);
  const f = kst(anchor + (off[0] + jitter) * 86400000);
  const t = kst(anchor + (off[1] + jitter) * 86400000);
  const window = safety
    ? null
    : { fromMonth: f.getUTCMonth() + 1, fromDay: f.getUTCDate(), toMonth: t.getUTCMonth() + 1, toDay: t.getUTCDate() };

  const firstLine = safety
    ? "오늘은 연락하지 않아도 괜찮아. 나를 먼저 지키자."
    : light === "green"
      ? "문득 생각나서 연락했어. 답은 편할 때 해도 돼."
      : light === "yellow"
        ? "잘 지내? 갑자기 생각나서 한 줄만 남겨."
        : "오늘은 연락하지 않아도 괜찮아. 나를 먼저 지키자.";
  const firstLineNote = safety || light === "red" ? "지금은 그 사람이 아니라 나에게 보내는 첫 문장이에요" : light === "yellow" ? "보낼 시점이 되면 쓰는 첫 문장이에요" : "그대로 보내도 부담이 적은 첫 문장이에요";

  return {
    index,
    indexLabel: ex ? "재회 가능성 지수" : "관계 가능성 지수",
    reasons,
    light,
    lightTitle: LIGHT[light].title,
    action: safety ? "연락하지 말고, 믿을 수 있는 사람이나 전문 기관과 먼저 이야기하기" : LIGHT[light].action,
    window,
    firstLine,
    firstLineNote,
    compat: compatOf(o.applicant_birth_year, o.partner_birth_year, key),
  };
}
