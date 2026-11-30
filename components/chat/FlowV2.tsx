"use client";
/**
 * 11/29 운영자 지시: 청월당 카톡 분석과 같은 구성으로 (파일 올리기부터)
 * 단계 1/4 관계 → 2/4 파일 → 3/4 대화 도착 → 4/4 (선택) 사정 → 숫자 이야기 슬라이드 → 해석 받기
 * 숫자는 전부 이 휴대폰 안에서 계산 (서버로 보내지 않음). 상대 마음은 '가능성'으로만.
 */
import { useEffect, useMemo, useState } from "react";
import type { Msg } from "@/lib/chat/kakao-parse";

const KST = 9 * 3600 * 1000;
const DAY = 86400000;
const dayKey = (t: number) => new Date(t + KST).toISOString().slice(0, 10);
const hourOf = (t: number) => new Date(t + KST).getUTCHours();
const fmtDate = (t: number) => {
  const d = new Date(t + KST);
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
};
const fmtTime = (t: number) => {
  const d = new Date(t + KST);
  const h = d.getUTCHours();
  return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

/** 상단 진행 막대 (n칸 중 k칸) */
export function StepBar({ k, n }: { k: number; n: number }) {
  return (
    <div className="flex gap-1.5" aria-label={`${n}단계 중 ${k}단계`}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`h-[3px] flex-1 rounded-full ${i < k ? "bg-ivory" : "bg-white/15"}`} />
      ))}
    </div>
  );
}

/* ───────── 3/4 대화 도착 ───────── */
export function ArrivedStep({ count, onNext, onBack }: { count: number; onNext: () => void; onBack: () => void }) {
  useEffect(() => {
    const id = setTimeout(onNext, 1600);
    return () => clearTimeout(id);
  }, [onNext]);
  return (
    <div className="mx-auto max-w-[560px] px-5 pb-24 pt-20">
      <button type="button" onClick={onBack} aria-label="뒤로" className="mb-3 text-[1.4rem] text-ivory">‹</button>
      <StepBar k={3} n={4} />
      <div className="mt-8 flex flex-col items-center rounded-3xl border border-white/10 bg-white/[0.04] px-6 py-10 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#e46b8a] text-[1.8rem] font-bold text-white">✓</span>
        <p className="font-display mt-5 text-[1.5rem] font-bold text-ivory">대화 도착했어요</p>
        <p className="mt-1 text-[0.95rem] text-ivory-dim">{count.toLocaleString()}개 메시지</p>
      </div>
    </div>
  );
}

/* ───────── 4/4 (선택) 카톡에 없는 사정 ───────── */
export function NoteStep({ value, onChange, onNext, onBack }: { value: string; onChange: (v: string) => void; onNext: () => void; onBack: () => void }) {
  return (
    <div className="mx-auto flex min-h-[100svh] max-w-[560px] flex-col px-5 pb-8 pt-20">
      <button type="button" onClick={onBack} aria-label="뒤로" className="mb-3 self-start text-[1.4rem] text-ivory">‹</button>
      <StepBar k={4} n={4} />
      <h2 className="font-display mt-6 text-[1.45rem] font-bold leading-snug text-ivory">
        카톡에 없는 사정이 있으면 알려 주세요 <span className="text-[0.95rem] font-normal text-ivory-dim">(선택)</span>
      </h2>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 500))}
        rows={8}
        placeholder="어제 크게 싸웠어요, 요즘 연락이 줄었어요, 이 말이 무슨 뜻인지 모르겠어요…"
        className="mt-5 w-full flex-none resize-none rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-4 text-[0.95rem] leading-[1.7] text-ivory placeholder:text-white/35 focus:border-[#e46b8a]/60 focus:outline-none"
      />
      <p className="mt-2 text-right text-[0.74rem] text-ivory-dim">{value.length}/500 · 비워 둬도 돼요</p>
      <div className="flex-1" />
      <button type="button" onClick={onNext} className="mt-6 min-h-14 w-full rounded-full bg-[#e46b8a] text-[1.02rem] font-bold text-white active:opacity-85">
        서아한테 넘기기
      </button>
    </div>
  );
}

/* ───────── 숫자 이야기 ───────── */
const STOP = new Set(["그리고", "근데", "그래서", "그럼", "이제", "진짜", "너무", "그냥", "나도", "나는", "너는", "우리", "오늘", "내일", "지금", "아니", "그거", "이거", "저거", "있어", "없어", "했어", "하는", "하고", "해서", "같아", "같은", "이모티콘", "사진", "동영상", "삭제된", "메시지입니다"]);
/* 대상 ES2017 — 정규식 리터럴 대신 생성자로 (유니코드 속성) */
const EMOJI = new RegExp("\\p{Extended_Pictographic}", "gu");
const NON_LETTER = new RegExp("[^\\p{L}]", "gu");

function storyOf(msgs: Msg[], me: string, partner: string) {
  const two = msgs.filter((m) => m.who === me || m.who === partner);
  const from = two[0]?.t ?? 0;
  const to = two[two.length - 1]?.t ?? 0;
  const perDay = new Map<string, number>();
  const hours = Array(24).fill(0) as number[];
  const cnt = { me: 0, partner: 0 };
  const fast = { me: [0, 0], partner: [0, 0] };
  let silence = 0;
  let silenceAt = from;
  const words = { me: new Map<string, number>(), partner: new Map<string, number>() };
  const emo = { me: new Map<string, number>(), partner: new Map<string, number>() };
  const laughs: number[] = [];
  for (let i = 0; i < two.length; i++) {
    const m = two[i];
    const side = m.who === me ? "me" : "partner";
    cnt[side]++;
    const dk = dayKey(m.t);
    perDay.set(dk, (perDay.get(dk) ?? 0) + 1);
    hours[hourOf(m.t)]++;
    if (i > 0) {
      const gap = m.t - two[i - 1].t;
      if (gap > silence) {
        silence = gap;
        silenceAt = two[i - 1].t;
      }
      if (two[i - 1].who !== m.who) {
        fast[side][1]++;
        if (gap <= 5 * 60000) fast[side][0]++;
      }
    }
    for (const run of m.text.match(/ㅋ{2,}/g) ?? []) laughs.push(run.length);
    for (const e of m.text.match(EMOJI) ?? []) emo[side].set(e, (emo[side].get(e) ?? 0) + 1);
    for (const raw of m.text.split(/\s+/)) {
      const w = raw.replace(NON_LETTER, "");
      if (w.length < 2 || w.length > 6 || /^[ㄱ-ㅎㅏ-ㅣ]+$/.test(w) || STOP.has(w)) continue;
      words[side].set(w, (words[side].get(w) ?? 0) + 1);
    }
  }
  const top = (mp: Map<string, number>, n: number) => [...mp.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
  /* 연속으로 이어진 날 */
  const keys = [...perDay.keys()].sort();
  let streak = 0;
  let run = 0;
  let prev = 0;
  for (const k of keys) {
    const t = Date.parse(k);
    run = prev && t - prev === DAY ? run + 1 : 1;
    streak = Math.max(streak, run);
    prev = t;
  }
  let busiest = { day: keys[0] ?? "", n: 0 };
  for (const [k, n] of perDay) if (n > busiest.n) busiest = { day: k, n };
  const peak = hours.indexOf(Math.max(...hours));
  /* 마지막 날부터 거꾸로 (대화 기간만큼, 20칸 단위 · 최대 140일) */
  const endDay = Date.parse(dayKey(to));
  const spanDays = Math.round((endDay - Date.parse(dayKey(from))) / DAY) + 1;
  const nCells = Math.min(140, Math.max(40, Math.ceil(spanDays / 20) * 20));
  const cells = Array.from({ length: nCells }, (_, i) => perDay.get(new Date(endDay - (nCells - 1 - i) * DAY).toISOString().slice(0, 10)) ?? 0);
  const maxCell = Math.max(1, ...cells);
  laughs.sort((a, b) => a - b);
  /* 11/30 D-2: 관계 온도 (무료) — 말의 균형 · 상대 답장 속도 · 이야기한 날 비율 · 최근 2주 흐름 */
  const spanAll = Math.max(1, spanDays);
  const recent = cells.slice(-14).reduce((x, y) => x + y, 0) / 14;
  const overall = two.length / spanAll;
  const trend = overall ? Math.min(1.5, recent / overall) / 1.5 : 0;
  const balance = two.length ? 1 - Math.abs(cnt.me - cnt.partner) / two.length : 0;
  const pFast = fast.partner[1] ? fast.partner[0] / fast.partner[1] : 0;
  const density = Math.min(1, perDay.size / spanAll / 0.7);
  const parts = { balance, pFast, density, trend };
  const temp = Math.max(5, Math.min(98, Math.round(25 * balance + 25 * pFast + 25 * density + 25 * trend)));
  const weakest = (Object.entries(parts) as [keyof typeof parts, number][]).sort((x, y) => x[1] - y[1])[0][0];
  return {
    temp,
    weakest,
    trendUp: recent >= overall,
    total: two.length,
    from,
    to,
    span: Math.max(1, Math.round((Date.parse(dayKey(to)) - Date.parse(dayKey(from))) / DAY) + 1),
    active: perDay.size,
    first: two.slice(0, 5),
    cnt,
    hours,
    peak,
    fastRate: {
      me: fast.me[1] ? Math.round((fast.me[0] / fast.me[1]) * 100) : 0,
      partner: fast.partner[1] ? Math.round((fast.partner[0] / fast.partner[1]) * 100) : 0,
    },
    streak,
    busiest,
    silenceDays: Math.max(0, Math.round(silence / DAY)),
    silenceHours: Math.round(silence / 3600000),
    silenceAt,
    cells,
    maxCell,
    words: { me: top(words.me, 3), partner: top(words.partner, 3) },
    emo: { me: top(emo.me, 3), partner: top(emo.partner, 3) },
    laugh: laughs.length ? laughs[Math.floor(laughs.length / 2)] : 0,
    laughMax: laughs.length ? laughs[laughs.length - 1] : 0,
  };
}

function SeoaLine({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-6 flex items-center gap-3 border-t border-white/10 pt-5">
      <img src="/wolhwa/seoa/avatar.webp" alt="서아" className="h-10 w-10 shrink-0 rounded-full object-cover" />
      <p className="text-[0.9rem] leading-[1.6] text-ivory">{children}</p>
    </div>
  );
}
const Box = ({ k, v, s }: { k: string; v: string; s?: string }) => (
  <div className="rounded-2xl bg-white/[0.06] px-4 py-4">
    <p className="text-[0.78rem] text-ivory-dim">{k}</p>
    <p className="mt-1 text-[1.5rem] font-bold text-ivory">{v}</p>
    {s && <p className="mt-0.5 text-[0.72rem] text-ivory-dim">{s}</p>}
  </div>
);

export function StoryStep({
  msgs,
  me,
  partner,
  partnerLabel,
  onDone,
  onBack,
}: {
  msgs: Msg[];
  me: string;
  partner: string;
  partnerLabel: string;
  onDone: () => void;
  onBack: () => void;
}) {
  const s = useMemo(() => storyOf(msgs, me, partner), [msgs, me, partner]);
  const [loading, setLoading] = useState(true);
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setLoading(false), 1400);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [i]);
  const P = partnerLabel;
  const tie = Math.abs(s.cnt.me - s.cnt.partner) <= s.total * 0.04;
  const more = s.cnt.me >= s.cnt.partner ? "내" : `${P}`;
  const pct = (n: number) => Math.round((n / Math.max(1, s.total)) * 100);

  const slides: { kicker: string; title: string; body: React.ReactNode }[] = [
    {
      kicker: "서아가 다 읽었어요",
      title: `나와 ${P},\n이 방의 기록이에요`,
      body: (
        <>
          <p className="font-display text-[3rem] font-black leading-none text-ivory">
            {s.total.toLocaleString()}
            <span className="ml-1 text-[1.2rem] font-bold">개</span>
          </p>
          <p className="mt-3 text-[0.92rem] text-ivory-dim">
            {fmtDate(s.from)}부터 {fmtDate(s.to)}까지
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Box k="이어 온 날" v={`${s.span.toLocaleString()}일`} />
            <Box k="실제로 이야기한 날" v={`${s.active.toLocaleString()}일`} />
          </div>
        </>
      ),
    },
    {
      kicker: "처음",
      title: "이 방은 이렇게 시작했어요",
      body: (
        <div className="rounded-2xl bg-[#b2c7d9] px-4 py-4">
          <p className="mb-3 text-center text-[0.74rem] text-[#3f4b56]">{fmtDate(s.first[0]?.t ?? s.from)}</p>
          <div className="flex flex-col gap-2.5">
            {s.first.map((m, k) => {
              const mine = m.who === me;
              return (
                <div key={k} className={`flex items-end gap-1.5 ${mine ? "justify-end" : ""}`}>
                  {mine && <span className="text-[0.62rem] text-[#3f4b56]">{fmtTime(m.t)}</span>}
                  <span className={`max-w-[75%] rounded-2xl px-3 py-2 text-[0.88rem] text-[#191919] ${mine ? "rounded-tr-md bg-[#fee500]" : "rounded-tl-md bg-white"}`}>
                    {m.text.length > 60 ? `${m.text.slice(0, 60)}…` : m.text}
                  </span>
                  {!mine && <span className="text-[0.62rem] text-[#3f4b56]">{fmtTime(m.t)}</span>}
                </div>
              );
            })}
          </div>
        </div>
      ),
    },
    {
      kicker: "주고받은 말",
      title: tie ? "둘이 거의\n똑같이 말했어요" : `${more} 쪽이\n더 많이 말했어요`,
      body: (
        <>
          {(
            [
              ["나", s.cnt.me, "bg-[#e46b8a]"],
              [P, s.cnt.partner, "bg-white/50"],
            ] as const
          ).map(([n, c, color]) => (
            <div key={n} className="mb-5">
              <p className="flex justify-between text-[0.95rem] text-ivory">
                <span>{n}</span>
                <b>{pct(c)}%</b>
              </p>
              <div className="mt-2 h-2.5 rounded-full bg-white/10">
                <div className={`h-full rounded-full ${color}`} style={{ width: `${pct(c)}%` }} />
              </div>
            </div>
          ))}
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Box k="나" v={`${s.cnt.me.toLocaleString()}개`} />
            <Box k={P} v={`${s.cnt.partner.toLocaleString()}개`} />
          </div>
        </>
      ),
    },
    {
      kicker: "대화의 리듬",
      title: `이 방이 가장 활발한 건\n${s.peak === 0 ? "자정 무렵" : `${s.peak < 5 ? "새벽" : s.peak < 12 ? "오전" : s.peak < 18 ? "오후" : "밤"} ${s.peak % 12 || 12}시`}`,
      body: (
        <>
          <div className="flex h-36 items-end gap-[3px]">
            {s.hours.map((h, k) => (
              <span key={k} className={`flex-1 rounded-t ${k === s.peak ? "bg-[#e46b8a]" : "bg-white/25"}`} style={{ height: `${Math.max(3, (h / Math.max(1, ...s.hours)) * 100)}%` }} />
            ))}
          </div>
          <p className="mt-2 flex justify-between text-[0.7rem] text-ivory-dim">
            <span>0시</span>
            <span>6시</span>
            <span>12시</span>
            <span>18시</span>
            <span>23시</span>
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Box k="내 5분 안 답장" v={`${s.fastRate.me}%`} />
            <Box k={`${P} 5분 안 답장`} v={`${s.fastRate.partner}%`} />
          </div>
        </>
      ),
    },
    {
      kicker: "쌓인 날들",
      title: s.streak >= 3 ? `${s.streak}일 동안\n하루도 안 빠졌어요` : `${s.active}일 동안\n이야기를 나눴어요`,
      body: (
        <>
          <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[3px]">
            {s.cells.map((c, k) => (
              <span
                key={k}
                className="aspect-square rounded-[3px]"
                style={{ background: c ? `rgba(228,107,138,${0.25 + 0.75 * (c / s.maxCell)})` : "rgba(255,255,255,0.08)" }}
              />
            ))}
          </div>
          <p className="mt-2 text-right text-[0.7rem] text-ivory-dim">최근 {s.cells.length}일</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Box k="가장 많이 이야기한 날" v={`${s.busiest.n.toLocaleString()}개`} s={s.busiest.day ? fmtDate(Date.parse(s.busiest.day)) : ""} />
            <Box k="가장 길었던 침묵" v={s.silenceDays >= 1 ? `${s.silenceDays}일` : `${s.silenceHours}시간`} s={fmtDate(s.silenceAt)} />
          </div>
          <SeoaLine>{s.streak >= 14 ? "이 정도로 이어졌다면 습관보다 생활에 가까워요." : "숫자 하나로는 마음을 단정할 수 없어요. 흐름을 같이 볼게요."}</SeoaLine>
        </>
      ),
    },
    {
      kicker: "말버릇",
      title: "자주 쓰는 말에\n그 사람이 담겨 있어요",
      body: (
        <>
          {(
            [
              ["나", s.words.me, s.emo.me],
              [P, s.words.partner, s.emo.partner],
            ] as const
          ).map(([n, w, e]) => (
            <div key={n} className="mb-5">
              <p className="text-[0.95rem] font-semibold text-ivory">{n}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {w.map((x) => (
                  <span key={x} className="rounded-full border border-white/20 px-3 py-1.5 text-[0.86rem] text-ivory">{x}</span>
                ))}
                {e.length > 0 && <span className="rounded-full bg-white/10 px-3 py-1.5 text-[0.86rem]">{e.join("")}</span>}
              </div>
            </div>
          ))}
          {s.laugh > 0 && <p className="text-[0.84rem] text-ivory-dim">한 번 웃으면 ㅋ {s.laugh}개</p>}
          <SeoaLine>{s.laughMax >= 6 ? `ㅋ 최고 기록은 ${s.laughMax}연타예요.` : "말버릇에는 그 사람의 온도가 묻어 있어요."}</SeoaLine>
        </>
      ),
    },
    {
      kicker: "관계 온도",
      title: `지금 이 방의 온도는\n${s.temp}°`,
      body: (() => {
        const st =
          s.temp >= 80 ? ["뜨거움", "매일 닿아 있는 사이"]
          : s.temp >= 60 ? ["따뜻함", "서로 챙기는 사이"]
          : s.temp >= 40 ? ["미지근함", "온도 차가 생기기 시작한 사이"]
          : s.temp >= 20 ? ["식어 가는 중", "한쪽이 더 기다리는 사이"]
          : ["거의 멈춤", "대화가 끊겨 있는 사이"];
        const why =
          s.weakest === "balance" ? `말의 양이 ${more} 쪽으로 기울어 있어요.`
          : s.weakest === "pFast" ? `${P}의 답장이 늦게 오는 편이에요.`
          : s.weakest === "density" ? "이야기한 날보다 비어 있는 날이 더 많아요."
          : "최근 2주 대화가 예전보다 줄었어요.";
        return (
          <>
            <div className="relative h-4 rounded-full bg-gradient-to-r from-[#7fb2ff] via-[#f3d36b] to-[#e46b8a]">
              <span className="absolute -top-1.5 h-7 w-1.5 -translate-x-1/2 rounded-full bg-white shadow" style={{ left: `${s.temp}%` }} />
            </div>
            <p className="mt-2 flex justify-between text-[0.7rem] text-ivory-dim">
              <span>거의 멈춤</span>
              <span>미지근</span>
              <span>뜨거움</span>
            </p>
            <div className="mt-6 rounded-2xl bg-white/[0.06] px-4 py-4">
              <p className="text-[0.78rem] text-ivory-dim">지금 단계</p>
              <p className="mt-1 text-[1.25rem] font-bold text-ivory">
                {st[0]} <span className="text-[0.95rem] font-semibold text-ivory-dim">· {st[1]}</span>
              </p>
              <p className="mt-2 text-[0.88rem] leading-[1.6] text-ivory">
                {why} {s.trendUp ? "그래도 최근 흐름은 예전보다 활발해요." : "최근 흐름은 예전보다 조용해요."}
              </p>
            </div>
            <p className="mt-3 text-[0.72rem] leading-[1.6] text-ivory-dim">말의 균형 · 답장 속도 · 이야기한 날 · 최근 2주 흐름으로 계산한 값이에요. 상대의 마음을 확인한 숫자는 아니에요.</p>
            <SeoaLine>온도가 왜 이렇게 됐는지, 언제부터 달라졌는지는 실제 문장을 보고 읽어 드릴게요.</SeoaLine>
          </>
        );
      })(),
    },
    {
      kicker: "숫자는 여기까지",
      title: "숫자 뒤의 마음은\n서아가 같이 읽을게요",
      body: (
        <div className="flex flex-col items-center text-center">
          <img src="/wolhwa/seoa/set/cut_offer.webp" alt="" className="seoa-float seoa-fade-b w-[62%] max-w-[260px]" />
          <p className="mt-3 text-[0.92rem] leading-[1.75] text-ivory-dim">
            답장 속도와 말투가 언제부터 달라졌는지,
            <br />
            지금 보내면 안 되는 말과 다음에 보낼 문장까지
            <br />
            실제 대화 문장을 근거로 정리해 드려요.
          </p>
        </div>
      ),
    },
  ];
  const last = i === slides.length - 1;
  const sl = slides[i];

  if (loading)
    return (
      <div className="flex min-h-[100svh] items-center justify-center">
        <p className="text-[0.95rem] text-ivory-dim">대화 기록 확인 중…</p>
      </div>
    );

  return (
    <div className="mx-auto flex min-h-[100svh] max-w-[560px] flex-col px-5 pb-8 pt-20">
      <button type="button" onClick={i ? () => setI(i - 1) : onBack} aria-label="뒤로" className="mb-3 self-start text-[1.4rem] text-ivory">‹</button>
      <StepBar k={i + 1} n={slides.length} />
      <p className="mt-6 text-[0.8rem] text-ivory-dim">{sl.kicker}</p>
      <h2 className="font-display mt-1.5 whitespace-pre-line text-[1.55rem] font-bold leading-snug text-ivory">{sl.title}</h2>
      <div className="mt-7">{sl.body}</div>
      <div className="flex-1" />
      <div className="mt-8 flex gap-2.5">
        {i > 0 && (
          <button type="button" onClick={() => setI(i - 1)} className="min-h-14 w-[30%] rounded-full border border-white/25 text-[1rem] text-ivory">
            이전
          </button>
        )}
        <button type="button" onClick={() => (last ? onDone() : setI(i + 1))} className="min-h-14 flex-1 rounded-full bg-[#e46b8a] text-[1.02rem] font-bold text-white active:opacity-85">
          {last ? "서아의 해석 받아보기" : "다음"}
        </button>
      </div>
    </div>
  );
}
