"use client";
/**
 * 11/30 운영자 요청 A-1~6: 재회 미리보기 맨 앞 '판단' 카드.
 * - 재회 가능성 지수(0~100): 김서린 유리창을 문질러야 보임(60% 이상 닦으면 전부 공개)
 * - 근거 +/− 3줄, 신호등 결론 + 바로 할 행동 1개
 * - 연락 검토 시점: 날짜 숫자는 흐리게(실제 숫자는 화면에 넣지 않음), 이유는 잠금
 * - 재미로 보는 궁합: 점수 숫자는 흐리게, 한 줄 해석 무료, 상세는 잠금
 * - 보낼 첫 문장 1줄 무료, 나머지는 잠금
 * 퍼센트·날짜 옆에는 월화 이미지 (운영자 요청)
 */
import { useEffect, useRef, useState } from "react";
import type { RitualSignals } from "@/lib/ritual-signals";
import { sendSiteEvent } from "@/lib/site-track";

const LIGHT_UI = {
  green: { dot: "#2f9e5b", bg: "#eef8f1", label: "🟢" },
  yellow: { dot: "#d9a400", bg: "#fdf7e3", label: "🟡" },
  red: { dot: "#c43c3c", bg: "#fbefee", label: "🔴" },
} as const;

function FogGlass({ children, orderNumber }: { children: React.ReactNode; orderNumber: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  const [touched, setTouched] = useState(false);
  const drawing = useRef(false);
  const moves = useRef(0);

  useEffect(() => {
    const c = cv.current;
    const w = wrap.current;
    if (!c || !w) return;
    const r = w.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(r.width * dpr);
    c.height = Math.round(r.height * dpr);
    const g = c.getContext("2d");
    if (!g) return;
    g.scale(dpr, dpr);
    const grad = g.createLinearGradient(0, 0, r.width, r.height);
    grad.addColorStop(0, "rgba(236,232,236,0.97)");
    grad.addColorStop(1, "rgba(214,208,216,0.97)");
    g.fillStyle = grad;
    g.fillRect(0, 0, r.width, r.height);
    /* 김 서린 물방울 느낌 */
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.35})`;
      g.beginPath();
      g.arc(Math.random() * r.width, Math.random() * r.height, 0.8 + Math.random() * 2.4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(90,70,80,0.75)";
    g.font = "600 15px Pretendard, sans-serif";
    g.textAlign = "center";
    g.fillText("손가락으로 문질러 닦아 보세요", r.width / 2, r.height / 2 + 5);
  }, []);

  const rub = (e: React.PointerEvent) => {
    if (!drawing.current || done) return;
    const c = cv.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const r = c.getBoundingClientRect();
    g.globalCompositeOperation = "destination-out";
    g.beginPath();
    g.arc(e.clientX - r.left, e.clientY - r.top, 24, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = "source-over";
    if (!touched) setTouched(true);
    if (++moves.current % 6 === 0) {
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let clear = 0;
      let n = 0;
      for (let i = 3; i < d.length; i += 4 * 16) {
        n++;
        if (d[i] < 40) clear++;
      }
      if (clear / n >= 0.6) {
        setDone(true);
        sendSiteEvent("preview_signal", { step: "glass", order: orderNumber });
      }
    }
  };

  return (
    <div ref={wrap} className="relative overflow-hidden rounded-2xl">
      {children}
      <canvas
        ref={cv}
        aria-label="김 서린 유리창 — 문질러서 닦기"
        className={`absolute inset-0 h-full w-full touch-none transition-opacity duration-700 ${done ? "pointer-events-none opacity-0" : "opacity-100"}`}
        onPointerDown={(e) => {
          drawing.current = true;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          rub(e);
        }}
        onPointerMove={rub}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
      {!done && touched && (
        <button type="button" onClick={() => setDone(true)} className="absolute bottom-2 right-3 text-[0.72rem] text-[#6a5f61] underline">
          한 번에 보기
        </button>
      )}
    </div>
  );
}

/* 실제 숫자는 화면(DOM)에 넣지 않고 흐린 가짜 숫자만 */
const Blur = ({ w = "2ch" }: { w?: string }) => (
  <span aria-hidden className="inline-block select-none align-baseline blur-[5px]" style={{ width: w }}>
    88
  </span>
);

export default function SignalPanel({
  s,
  name,
  orderNumber,
  onLock,
}: {
  s: RitualSignals;
  name: string;
  orderNumber: string;
  onLock: (n: number) => void;
}) {
  const ui = LIGHT_UI[s.light];
  const card = "rounded-2xl border border-[#ecdfd0] bg-white px-5 py-5";
  return (
    <section className="mx-auto mt-6 flex max-w-[640px] flex-col gap-3 px-5" aria-label="월화의 판단">
      {/* 1) 지수 — 유리창 닦기 */}
      <div className={card}>
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/wolhwa/v4/avatar.webp" alt="월화" className="h-11 w-11 shrink-0 rounded-full object-cover" />
          <div>
            <p className="text-[0.78rem] font-semibold text-[#8a6a33]">{name ? `${name}님의 ` : ""}{s.indexLabel}</p>
            <p className="text-[0.86rem] text-[#2a2326]">입력한 상황을 0~100으로 정리했어요</p>
          </div>
        </div>
        <div className="mt-4">
          <FogGlass orderNumber={orderNumber}>
            <div className="flex items-center justify-between bg-[#fbf7f2] px-5 py-6">
              <p className="font-display text-[3.2rem] font-black leading-none text-[#69263b]">
                {s.index}
                <span className="ml-1 text-[1.1rem] font-bold text-[#6a5f61]">/ 100</span>
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/wolhwa/v4/explain.webp" alt="" className="h-24 w-auto object-contain" />
            </div>
          </FogGlass>
        </div>
        <ul className="mt-4 flex flex-col gap-1.5">
          {s.reasons.map((r) => (
            <li key={r.text} className="flex gap-2 text-[0.88rem] leading-[1.6] text-[#2a2326]">
              <b className={`w-4 shrink-0 text-center ${r.sign === "+" ? "text-[#2f9e5b]" : "text-[#c43c3c]"}`}>{r.sign === "+" ? "+" : "−"}</b>
              {r.text}
            </li>
          ))}
        </ul>
        <p className="mt-3 rounded-xl bg-[#f6f1ea] px-3 py-2 text-[0.74rem] leading-[1.6] text-[#6a5f61]">
          가능성을 장담하는 수치가 아니라, 입력하신 상황을 정리한 지수예요.
        </p>
      </div>

      {/* 2) 신호등 결론 + 행동 1개 */}
      <div className={card} style={{ background: ui.bg }}>
        <p className="text-[0.78rem] font-semibold text-[#8a6a33]">월화의 결론</p>
        <p className="mt-1 flex items-center gap-2 text-[1.15rem] font-bold text-[#2a2326]">
          <span aria-hidden>{ui.label}</span>
          {s.lightTitle}
        </p>
        <p className="mt-2 text-[0.9rem] leading-[1.65] text-[#2a2326]">
          <b className="font-semibold">지금 할 것 하나 · </b>
          {s.action}
        </p>
      </div>

      {/* 3) 연락 검토 시점 — 숫자 흐림, 이유 잠금 */}
      {s.window && (
        <button type="button" onClick={() => onLock(60)} className={`${card} flex items-center gap-3 text-left`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/wolhwa/v4/wait.webp" alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
          <span className="flex-1">
            <span className="block text-[0.78rem] font-semibold text-[#8a6a33]">{s.light === "red" ? "다시 살펴볼 시점" : "연락 검토 시점"}</span>
            <span className="mt-0.5 block text-[1.15rem] font-bold text-[#2a2326]">
              {s.window.fromMonth}월 <Blur />일 ~ {s.window.toMonth !== s.window.fromMonth && `${s.window.toMonth}월 `}
              <Blur />일
            </span>
            <span className="mt-0.5 block text-[0.78rem] text-[#6a5f61]">정확한 날짜와 왜 그 시점인지는 전체 결과에서 🔒</span>
          </span>
        </button>
      )}

      {/* 4) 재미로 보는 궁합 */}
      {s.compat && (
        <div className={card}>
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/wolhwa/v4/smile.webp" alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            <div className="flex-1">
              <p className="text-[0.78rem] font-semibold text-[#8a6a33]">재미로 보는 궁합 · 무료</p>
              <p className="mt-0.5 text-[1.3rem] font-bold text-[#69263b]">
                <Blur w="2.2ch" />점
              </p>
            </div>
          </div>
          <p className="mt-3 text-[0.9rem] leading-[1.65] text-[#2a2326]">{s.compat.line}</p>
          <button type="button" onClick={() => onLock(61)} className="mt-2 text-[0.82rem] font-semibold text-[#69263b] underline underline-offset-2">
            🔒 점수와 상세 궁합 보기
          </button>
          <p className="mt-1 text-[0.7rem] text-[#9a8f91]">태어난 해로 보는 재미용 궁합이에요.</p>
        </div>
      )}

      {/* 6) 보낼 첫 문장 1줄 무료 */}
      <div className={card}>
        <p className="text-[0.78rem] font-semibold text-[#8a6a33]">보낼 첫 문장 · 무료 1줄</p>
        <p className="mt-2 rounded-2xl rounded-tr-md bg-[#fee500] px-4 py-2.5 text-[0.92rem] text-[#1a1215]">{s.firstLine}</p>
        <p className="mt-1.5 text-[0.76rem] text-[#6a5f61]">{s.firstLineNote}</p>
        <button type="button" onClick={() => onLock(62)} className="mt-3 w-full rounded-xl border border-dashed border-[#c9a7b1] px-3 py-2.5 text-left text-[0.84rem] text-[#a3243a]">
          🔒 이어서 보낼 문장 2개와 답장별 다음 말 · 이후 7일 흐름
        </button>
      </div>
    </section>
  );
}
