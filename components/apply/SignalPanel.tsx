"use client";
/**
 * 11/30 운영자 요청 A-1~6 → 11/30 2차(운영자: "너무 재미가 없다"): 다시 디자인.
 * - 한 장의 '월화의 판독' 다크 카드로 묶고, 월화 얼굴은 맨 위 한 번만.
 * - ① 지수: 버튼을 누르면 달빛 고리가 0→지수까지 차오르며 숫자가 올라감 + 단계 이름
 *   근거는 '열어 주는 신호 / 조심할 신호' 두 묶음
 * - ② 신호등: 램프 3개 중 하나가 켜짐 + 오늘 할 것 하나(체크 박스 모양)
 * - ③ 연락 시점: 흐린 달력(장식) + 날짜 숫자는 흐린 가짜 숫자(실제 숫자는 화면에 넣지 않음)
 * - ④ 궁합: 두 띠 동물이 마주 보고, 가운데 하트 안 점수는 흐림
 * - ⑤ 첫 문장: 카톡 대화창 모양 — 내 말풍선 1개 무료, 그다음은 잠금
 * 장담하는 수치가 아니라 '입력한 상황을 정리한 지수'라는 안내는 그대로.
 */
import { useEffect, useRef, useState } from "react";
import type { RitualSignals } from "@/lib/ritual-signals";
import { sendSiteEvent } from "@/lib/site-track";

const LAMP = { red: "#ff5a5f", yellow: "#ffc93c", green: "#3ddc84" } as const;
const ZODIAC: Record<string, string> = { 쥐: "🐭", 소: "🐮", 호랑이: "🐯", 토끼: "🐰", 용: "🐲", 뱀: "🐍", 말: "🐴", 양: "🐑", 원숭이: "🐵", 닭: "🐔", 개: "🐶", 돼지: "🐷" };
const ZRE = new RegExp("(쥐|소|호랑이|토끼|용|뱀|말|양|원숭이|닭|개|돼지)띠", "g");

function stageOf(n: number): string {
  if (n >= 75) return "다시 닿을 여지가 큰 편";
  if (n >= 55) return "조건이 맞으면 열리는 편";
  if (n >= 35) return "기다림이 먼저인 편";
  return "지금은 나를 먼저 돌볼 때";
}

/* 실제 숫자는 화면(DOM)에 넣지 않고 흐린 가짜 숫자만 */
const Blur = ({ w = "2ch", t = "88" }: { w?: string; t?: string }) => (
  <span aria-hidden className="inline-block select-none text-center align-baseline blur-[6px]" style={{ width: w }}>
    {t}
  </span>
);

function Card({ eyebrow, children, onClick }: { eyebrow: string; children: React.ReactNode; onClick?: () => void }) {
  const cls = "block w-full rounded-[20px] border border-white/10 bg-white/[0.04] px-4 py-4 text-left";
  const body = (
    <>
      <p className="text-[0.7rem] font-bold tracking-[0.18em] text-[#d8b878]">{eyebrow}</p>
      {children}
    </>
  );
  return onClick ? (
    <div role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => e.key === "Enter" && onClick()} className={`${cls} cursor-pointer active:bg-white/[0.07]`}>
      {body}
    </div>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/* ① 달빛 고리 지수 */
function MoonGauge({ value, orderNumber }: { value: number; orderNumber: string }) {
  const [shown, setShown] = useState(0);
  const [open, setOpen] = useState(false);
  const raf = useRef(0);
  const R = 70;
  const C = 2 * Math.PI * R;
  useEffect(() => {
    return () => cancelAnimationFrame(raf.current);
  }, []);
  const reveal = () => {
    if (open) return;
    setOpen(true);
    sendSiteEvent("preview_signal", { step: "glass", order: orderNumber });
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1600);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(value * e));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  const done = open && shown === value;
  return (
    <div className="flex flex-col items-center">
      <button type="button" onClick={reveal} aria-label={open ? `지수 ${value}` : "달빛 비춰서 지수 보기"} className="relative h-[180px] w-[180px]">
        <svg viewBox="0 0 180 180" className="absolute inset-0 h-full w-full -rotate-90">
          <defs>
            <linearGradient id="wh-moon" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f6dfa0" />
              <stop offset="100%" stopColor="#e4627b" />
            </linearGradient>
          </defs>
          <circle cx="90" cy="90" r={R} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="12" />
          <circle
            cx="90"
            cy="90"
            r={R}
            fill="none"
            stroke="url(#wh-moon)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - shown / 100)}
            style={{ filter: "drop-shadow(0 0 8px rgba(246,223,160,0.55))" }}
          />
        </svg>
        <span className={`absolute inset-[22px] flex flex-col items-center justify-center rounded-full ${open ? "bg-[#1a1013]" : "wh-pulse bg-gradient-to-br from-[#3a1d26] to-[#140b0e]"}`}>
          {open ? (
            <>
              <span className="font-display text-[3rem] font-black leading-none tabular-nums text-white">{shown}</span>
              <span className="mt-0.5 text-[0.72rem] text-white/50">/ 100</span>
            </>
          ) : (
            <>
              <span aria-hidden className="text-[2.2rem] leading-none">
                🌙
              </span>
              <span className="mt-1.5 text-[0.8rem] font-bold text-[#f6dfa0]">눌러서 달빛 비추기</span>
            </>
          )}
        </span>
      </button>
      <p className={`mt-3 rounded-full px-3.5 py-1.5 text-[0.86rem] font-bold transition-all duration-500 ${done ? "bg-[#f6dfa0] text-[#2a1418] opacity-100" : "bg-white/5 text-transparent opacity-0"}`}>
        {stageOf(value)}
      </p>
    </div>
  );
}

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
  const plus = s.reasons.filter((r) => r.sign === "+");
  const minus = s.reasons.filter((r) => r.sign !== "+");
  const zod: string[] = [];
  if (s.compat) {
    ZRE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = ZRE.exec(s.compat.line)) && zod.length < 2) zod.push(ZODIAC[m[1]]);
  }
  const who = name ? `${name}님` : "당신";

  return (
    <section className="mx-auto mt-6 max-w-[640px] px-4" aria-label="월화의 판단">
      <style>{`@keyframes whpulse{0%,100%{box-shadow:0 0 0 0 rgba(246,223,160,.35)}50%{box-shadow:0 0 0 14px rgba(246,223,160,0)}}.wh-pulse{animation:whpulse 2.2s ease-in-out infinite}`}</style>
      <div className="overflow-hidden rounded-[26px] bg-gradient-to-b from-[#2a1219] via-[#1a0d11] to-[#120a0c] px-4 pb-5 pt-5 text-white shadow-[0_18px_40px_rgba(60,20,30,0.25)]">
        {/* 머리 — 월화는 여기 한 번만 */}
        <div className="flex items-center gap-3 px-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/wolhwa/v4/avatar.webp" alt="월화" className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-[#d8b878]/60" />
          <div className="min-w-0">
            <p className="text-[0.72rem] font-bold tracking-[0.2em] text-[#d8b878]">月下緣 · 월화의 판독</p>
            <p className="mt-0.5 text-[1.02rem] font-bold leading-snug">{who}의 사연, 숫자로 먼저 보여 드릴게요</p>
          </div>
        </div>

        {/* ① 지수 */}
        <div className="mt-5 rounded-[22px] bg-white/[0.035] px-4 pb-4 pt-5">
          <p className="text-center text-[0.78rem] font-semibold text-white/70">{s.indexLabel}</p>
          <div className="mt-3">
            <MoonGauge value={s.index} orderNumber={orderNumber} />
          </div>
          {(plus.length > 0 || minus.length > 0) && (
            <div className="mt-4 grid gap-2">
              {plus.length > 0 && (
                <div className="rounded-2xl bg-[#3ddc84]/[0.08] px-3.5 py-3">
                  <p className="text-[0.72rem] font-bold text-[#7ef0b0]">열어 주는 신호 {plus.length}</p>
                  {plus.map((r) => (
                    <p key={r.text} className="mt-1 text-[0.86rem] leading-[1.55] text-white/90">
                      ✦ {r.text}
                    </p>
                  ))}
                </div>
              )}
              {minus.length > 0 && (
                <div className="rounded-2xl bg-[#ff5a5f]/[0.08] px-3.5 py-3">
                  <p className="text-[0.72rem] font-bold text-[#ff9a9d]">조심할 신호 {minus.length}</p>
                  {minus.map((r) => (
                    <p key={r.text} className="mt-1 text-[0.86rem] leading-[1.55] text-white/90">
                      ✦ {r.text}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
          <p className="mt-3 text-center text-[0.7rem] leading-[1.6] text-white/45">장담하는 수치가 아니라, 입력하신 상황을 정리한 지수예요.</p>
        </div>

        <div className="mt-3 grid gap-3">
          {/* ② 신호등 */}
          <Card eyebrow="월화의 결론">
            <div className="mt-2.5 flex items-center gap-3">
              <span className="flex shrink-0 gap-1.5 rounded-full bg-black/50 px-2.5 py-2">
                {(["red", "yellow", "green"] as const).map((c) => (
                  <span
                    key={c}
                    className="h-4 w-4 rounded-full"
                    style={c === s.light ? { background: LAMP[c], boxShadow: `0 0 12px ${LAMP[c]}` } : { background: "rgba(255,255,255,0.12)" }}
                  />
                ))}
              </span>
              <span className="text-[1.15rem] font-black">{s.lightTitle}</span>
            </div>
            <div className="mt-3 flex gap-2.5 rounded-2xl bg-white/[0.06] px-3.5 py-3">
              <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-[#d8b878] text-[0.7rem] text-[#d8b878]">
                ✓
              </span>
              <span>
                <span className="block text-[0.72rem] font-bold text-[#d8b878]">오늘 할 것 하나</span>
                <span className="mt-0.5 block text-[0.9rem] leading-[1.6] text-white/90">{s.action}</span>
              </span>
            </div>
          </Card>

          {/* ③ 연락 시점 — 흐린 달력은 장식(실제 날짜 위치와 무관) */}
          {s.window && (
            <Card eyebrow={s.light === "red" ? "다시 살펴볼 시점" : "연락 검토 시점"} onClick={() => onLock(60)}>
              <div className="mt-2.5 flex items-center gap-3.5">
                <div aria-hidden className="w-[108px] shrink-0 overflow-hidden rounded-xl bg-white text-[#2a1418]">
                  <p className="bg-[#e4627b] py-1 text-center text-[0.72rem] font-black text-white">{s.window.fromMonth}월</p>
                  <div className="grid select-none grid-cols-7 gap-[2px] p-1.5 blur-[2.5px]">
                    {Array.from({ length: 28 }, (_, i) => (
                      <span key={i} className={`h-2.5 rounded-[2px] ${i >= 9 && i <= 13 ? "bg-[#e4627b]" : "bg-[#efe4e6]"}`} />
                    ))}
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="text-[1.25rem] font-black leading-tight">
                    {s.window.fromMonth}월 <Blur />일
                    <br />~ {s.window.toMonth !== s.window.fromMonth ? `${s.window.toMonth}월 ` : ""}
                    <Blur />일
                  </p>
                  <p className="mt-1.5 text-[0.76rem] leading-[1.5] text-white/60">날짜와 &lsquo;왜 그때인지&rsquo;는 전체 결과에서</p>
                  <span className="mt-1.5 inline-block rounded-full bg-[#e4627b] px-2.5 py-1 text-[0.72rem] font-bold">🔒 날짜 열기</span>
                </div>
              </div>
            </Card>
          )}

          {/* ④ 궁합 */}
          {s.compat && (
            <Card eyebrow="재미로 보는 궁합 · 무료">
              <div className="mt-2.5 flex items-center justify-center gap-3">
                <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.07] text-[2.1rem]">
                  {zod[0] ?? "🌙"}
                </span>
                <button type="button" onClick={() => onLock(61)} className="relative flex h-[68px] w-[68px] items-center justify-center" aria-label="궁합 점수 열기">
                  <svg viewBox="0 0 24 24" className="absolute inset-0 h-full w-full" aria-hidden>
                    <path fill="#e4627b" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.6.7-1.4 2.2-2.6 4.3-2.6 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" />
                  </svg>
                  <span className="relative -mt-1 text-[1.05rem] font-black text-white">
                    <Blur w="2.2ch" />
                  </span>
                </button>
                <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.07] text-[2.1rem]">
                  {zod[1] ?? "🌙"}
                </span>
              </div>
              <p className="mt-3 text-center text-[0.9rem] leading-[1.6] text-white/90">{s.compat.line}</p>
              <button type="button" onClick={() => onLock(61)} className="mx-auto mt-2 block text-[0.8rem] font-bold text-[#f3b6c2] underline underline-offset-4">
                🔒 점수와 상세 궁합 보기
              </button>
              <p className="mt-1 text-center text-[0.68rem] text-white/40">태어난 해로 보는 재미용 궁합이에요.</p>
            </Card>
          )}

          {/* ⑤ 첫 문장 — 카톡 대화창 */}
          <Card eyebrow="보낼 첫 문장 · 무료 1줄">
            <div className="mt-2.5 rounded-2xl bg-[#9bbbd4] px-3 pb-3 pt-2.5">
              <p className="text-center text-[0.66rem] text-[#3f5566]">오늘</p>
              <div className="mt-1.5 flex justify-end">
                <span className="max-w-[85%] rounded-2xl rounded-tr-md bg-[#fee500] px-3.5 py-2 text-[0.9rem] leading-[1.5] text-[#191919]">{s.firstLine}</span>
              </div>
              <div className="mt-2 flex items-end gap-1.5">
                <span aria-hidden className="h-7 w-7 rounded-full bg-white/70" />
                <span className="rounded-2xl rounded-tl-md bg-white px-3 py-2 text-[0.9rem] tracking-[0.2em] text-[#999]">···</span>
              </div>
              <button type="button" onClick={() => onLock(62)} className="mt-2 flex w-full justify-end">
                <span className="max-w-[85%] rounded-2xl rounded-tr-md bg-[#fee500]/70 px-3.5 py-2 text-left text-[0.86rem] text-[#191919]">
                  <span aria-hidden className="select-none blur-[5px]">
                    답이 오면 이어서 보낼 말
                  </span>{" "}
                  🔒
                </span>
              </button>
            </div>
            <p className="mt-2 text-[0.76rem] text-white/60">{s.firstLineNote}</p>
            <button type="button" onClick={() => onLock(62)} className="mt-2.5 w-full rounded-xl border border-dashed border-[#e4627b]/60 px-3 py-2.5 text-left text-[0.82rem] font-semibold text-[#f3b6c2]">
              🔒 답이 왔을 때·안 왔을 때 다음 말 · 이후 7일 흐름
            </button>
          </Card>
        </div>
      </div>
    </section>
  );
}
