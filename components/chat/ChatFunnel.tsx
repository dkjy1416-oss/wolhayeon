"use client";

/**
 * 카톡 대화 분석 — 무료 선택형 질문 → 무료 대화 유형 → 상품 선택 → 주문 생성
 * 무료 단계는 API 비용 없음 (lib/chat/questions.freeChatType)
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PreviewExtras from "@/components/apply/PreviewExtras";
import { CHAT_QUESTIONS, CHAT_LOCKED_ITEMS, FILE_CTX_QUESTIONS, freeChatType } from "@/lib/chat/questions";
import { CHAT_PRICE_KRW, CHAT_BUNDLE_PRICE_KRW, CHAT_ALL_PRICE_KRW, type ChatProduct } from "@/lib/chat/types";
import { RITUAL_REGULAR_PRICE_KRW, BOOK_PRICE_KRW } from "@/lib/ritual-types";
import { sendSiteEvent } from "@/lib/site-track";
import ChatLanding from "@/components/chat/ChatLanding";
import type { SiteTotals } from "@/lib/site-totals";
import type { PublicReview } from "@/lib/reviews";
import ChatFileFlow, { StatsPreview, type FileReady } from "@/components/chat/ChatFileFlow";
import { StepBar, ArrivedStep, NoteStep, StoryStep } from "@/components/chat/FlowV2";
import { transcript } from "@/lib/chat/kakao-parse";
import SplitWords from "@/components/fx/SplitWords";
import InView from "@/components/fx/InView";
import ShareTypeButton from "@/components/chat/ShareTypeButton";
import ChatProcessing from "@/components/chat/ChatProcessing";

type Step = "intro" | "track" | "file" | "arrived" | "note" | "story" | "ctx" | "quiz" | "free" | "form";

const FILE_LOCKED = [
  /* 11/28: 상대 마음을 단정하는 듯한 문구 → '대화로 본 가능성'으로 */
  "숫자 뒤의 해석 — 대화로 본 그 사람 마음의 가능성",
  "우리 관계는 어디로 흘러갈까 — 만남·약속 얘기의 흐름",
  "말과 행동의 온도차 — 말과 실제 연락이 다른 지점",
  "대화가 달라진 날, 그날 무슨 말이 오갔는지",
  "지금 보내면 안 되는 문장",
  "다음에 보낼 메시지 3개와 예상 반응 · 1~2주 계획",
];

function readUtm(): Record<string, string> {
  try {
    const ft = JSON.parse(localStorage.getItem("wh_ft") ?? "{}") as Record<string, string>;
    const q = new URLSearchParams(location.search);
    const out: Record<string, string> = { ...ft };
    if (q.get("utm_source")) {
      out.s = q.get("utm_source") ?? "";
      out.m = q.get("utm_medium") ?? "";
      out.c = q.get("utm_campaign") ?? "";
      out.x = q.get("utm_content") ?? "";
    }
    return out;
  } catch {
    return {};
  }
}

const won = (n: number) => `${n.toLocaleString()}원`;

export default function ChatFunnel({ totals = null, reviews = [] }: { totals?: SiteTotals | null; reviews?: PublicReview[] } = {}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("intro");
  const [mode, setMode] = useState<"file" | "quiz">("file");
  const [fileData, setFileData] = useState<FileReady | null>(null);
  const [qi, setQi] = useState(0);
  const [ci, setCi] = useState(0);
  /* 11/28 두 갈래: on = 아직 이어지는 사이, ex = 이미 헤어진 사이 */
  const [track, setTrack] = useState<"on" | "ex" | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  /* 11/29 청월당 구성 4/4: (선택) 카톡에 없는 사정 */
  const [note, setNote] = useState("");
  /* 11/29: 관계 카드에서 이미 고른 경우 상황 질문의 '어떤 사이'는 건너뜀 */
  const [relFixed, setRelFixed] = useState(false);
  /* 11/29: 결제 팝업 시안대로 처음엔 추천(두 번째)을 골라 둠 */
  const [product, setProduct] = useState<ChatProduct>("chat_bundle");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [partnerLabel, setPartnerLabel] = useState("");
  const [guardianOk, setGuardianOk] = useState(false);
  const [agree, setAgree] = useState(false);
  const [marketingOk, setMarketingOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /* 11/23: 재회 분석과 묶음으로 이미 결제한 손님 (/chat?combo=WC-…&t=…) — 대화만 올리면 바로 리포트 */
  const [combo, setCombo] = useState<{ order: string; t: string } | null>(null);
  const [comboRun, setComboRun] = useState(false);

  /* 공유 링크(/chat/type/…)에서 "나도 해 보기"로 들어오면 바로 무료 질문부터 */
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const co = sp.get("combo");
    const ct = sp.get("t");
    if (co && ct && /^WC-\d{8}-[A-Z0-9]{5}$/.test(co)) {
      setCombo({ order: co, t: ct });
      setMode("file");
      setStep("file");
      return;
    }
    /* 11/23: 결과 예시 페이지의 '이 리포트 받기' 버튼 — 바로 대화 파일 올리기부터 */
    if (sp.get("track") === "ex" || sp.get("track") === "on") {
      const tk = sp.get("track") as "on" | "ex";
      setTrack(tk);
      if (tk === "ex") setAnswers((a) => ({ ...a, rel: "ex" }));
    }
    if (sp.get("start") === "file") {
      setMode("file");
      setStep("file");
      sendSiteEvent("chat_start", { step: "file" });
      return;
    }
    if (sp.get("start") === "quiz") {
      setMode("quiz");
      setStep("quiz");
      sendSiteEvent("chat_start", { step: "quiz" });
    }
  }, []);

  const free = useMemo(() => (mode === "quiz" && (step === "free" || step === "form") ? freeChatType(answers) : null), [mode, step, answers]);
  const thisYear = new Date().getFullYear();
  const age = birthYear ? thisYear - Number(birthYear) - 1 : null;
  const minor = age !== null && age < 19;
  const under14 = age !== null && age < 14;

  const pick = (v: string) => {
    const q = CHAT_QUESTIONS[qi];
    const next = { ...answers, [q.id]: v };
    setAnswers(next);
    if (qi + 1 < CHAT_QUESTIONS.length) setQi(qi + 1);
    else {
      setStep("free");
      sendSiteEvent("preview_view", { order: "" });
      window.scrollTo({ top: 0 });
    }
  };

  const submit = async () => {
    setErr(null);
    /* 11/28: 서버까지 가기 전에 빠진 칸을 바로 알려 줌 */
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErr("결과 받을 이메일을 확인해 주세요.");
    if (!birthYear) return setErr("출생연도를 골라 주세요.");
    if (!agree) return setErr("안내 사항에 동의해 주세요.");
    if (under14) return setErr("만 14세 미만은 결제할 수 없어요.");
    if (minor && !guardianOk) return setErr("보호자 동의를 확인해 주세요.");
    setBusy(true);
    try {
      const r = await fetch("/api/chat/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          /* 11/28: 파일 분석도 상황 질문(건너뛰기 가능) 답을 함께 보냄 */
          answers,
          note,
          source: mode === "file" ? "file" : "images",
          stats: fileData ? { ...fileData.stats, meName: "", partnerName: "" } : null,
          name, email, birthYear: Number(birthYear), guardianOk, marketingOk, product, partnerLabel, mySide: "right", utm: readUtm(),
        }),
      });
      const j = (await r.json()) as { ok: boolean; orderNumber?: string; token?: string; message?: string };
      if (!j.ok || !j.orderNumber) throw new Error(j.message ?? "잠시 후 다시 시도해 주세요.");
      if (mode === "file" && fileData) {
        /* 결제 화면으로 가기 전에 대화 원문 저장 — 상대 이름은 호칭으로 바꿔서 보냄 */
        const text = transcript(fileData.msgs, fileData.meName, fileData.partnerName, partnerLabel.trim() || "그 사람");
        const u = await fetch("/api/chat/upload-text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order: j.orderNumber, t: j.token, text }),
        });
        const uj = (await u.json().catch(() => ({}))) as { ok?: boolean; message?: string };
        if (!uj.ok) throw new Error(uj.message ?? "대화 저장에 실패했어요. 다시 시도해 주세요.");
      }
      sendSiteEvent("apply_complete", { order: "" });
      router.push(`/chat/order/${j.orderNumber}?t=${encodeURIComponent(j.token ?? "")}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요.");
      setBusy(false);
    }
  };

  const comboSubmit = async () => {
    if (!combo || !fileData) return;
    setErr(null);
    setBusy(true);
    try {
      const text = transcript(fileData.msgs, fileData.meName, fileData.partnerName, partnerLabel.trim() || "그 사람");
      const u = await fetch("/api/chat/upload-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: combo.order, t: combo.t, text }),
      });
      const uj = (await u.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!uj.ok) throw new Error(uj.message ?? "대화 저장에 실패했어요. 다시 시도해 주세요.");
      setComboRun(true);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const goNote = useCallback(() => {
    setStep("note");
    window.scrollTo({ top: 0 });
  }, []);
  const card = "fx-glass rounded-2xl px-5 py-5";
  const btn =
    "fx-sheen inline-flex min-h-14 w-full items-center justify-center rounded-full border border-gold/30 bg-gradient-to-b from-burgundy to-burgundy-deep px-5 text-[0.97rem] font-semibold text-ivory active:opacity-85 disabled:opacity-50";

  if (combo && comboRun) return <ChatProcessing orderNumber={combo.order} token={combo.t} />;

  if (combo && step === "free" && fileData)
    return (
      <div className="mx-auto max-w-[560px] px-5 pb-28 pt-24">
        <StatsPreview s={fileData.stats} partnerLabel={partnerLabel.trim() || "그 사람"} />
        <div className={`${card} mt-6 flex flex-col gap-3`}>
          <p className="text-[0.9rem] font-semibold text-ivory">결제가 끝난 카톡 대화 분석이에요</p>
          <p className="text-[0.82rem] leading-[1.7] text-ivory-dim">이 대화로 해석 리포트와 다음에 보낼 메시지를 만들어 드려요. 보통 1~2분 걸려요.</p>
          <label className="text-[0.82rem] text-ivory-dim">
            상대를 부를 호칭 (실명 대신, 예: 그 사람 · 그 애 · J)
            <input value={partnerLabel} onChange={(e) => setPartnerLabel(e.target.value)} maxLength={12} placeholder="그 사람" className="mt-1 h-12 w-full rounded-xl border border-gold-dim bg-ink px-3 text-ivory" />
          </label>
          {err && <p className="text-[0.84rem] text-thread">{err}</p>}
          <button type="button" className={btn} onClick={comboSubmit} disabled={busy}>
            {busy ? "올리는 중…" : "이 대화로 리포트 만들기"}
          </button>
        </div>
      </div>
    );

  if (step === "intro")
    return (
      <ChatLanding
        totals={totals}
        reviews={reviews}
        onFile={() => {
          setMode("file");
          setStep("track");
          sendSiteEvent("chat_start", { step: "file" });
          window.scrollTo({ top: 0 });
        }}
        onQuiz={() => {
          setMode("quiz");
          setStep("quiz");
          sendSiteEvent("chat_start", { step: "quiz" });
          window.scrollTo({ top: 0 });
        }}
      />
    );

  if (step === "file")
    return (
      <ChatFileFlow
        onReady={(r) => {
          setFileData(r);
          /* 11/28: 결제 끝난 묶음 손님은 바로, 나머지는 상황 질문 3개(건너뛰기 가능) 뒤 무료 결과 */
          if (combo) {
            setStep("free");
            sendSiteEvent("preview_view", { order: "" });
          } else {
            /* 11/29 청월당 구성: 3/4 대화 도착 → 4/4 (선택) 사정 → 숫자 이야기 */
            setStep("arrived");
          }
          window.scrollTo({ top: 0 });
        }}
        onQuiz={() => {
          setMode("quiz");
          setStep("quiz");
        }}
        onBack={combo ? undefined : () => setStep("track")}
      />
    );

  if (step === "arrived" && fileData)
    return <ArrivedStep count={fileData.msgs.length} onBack={() => setStep("file")} onNext={goNote} />;

  if (step === "note")
    return (
      <NoteStep
        value={note}
        onChange={setNote}
        onBack={() => setStep("file")}
        onNext={() => {
          sendSiteEvent("chat_ctx", { step: note.trim() ? "note" : "note_skip" });
          setStep("story");
          window.scrollTo({ top: 0 });
        }}
      />
    );

  if (step === "story" && fileData)
    return (
      <StoryStep
        msgs={fileData.msgs}
        me={fileData.meName}
        partner={fileData.partnerName}
        partnerLabel={partnerLabel.trim() || "그 사람"}
        onBack={() => setStep("note")}
        onDone={() => {
          setStep("free");
          sendSiteEvent("preview_view", { order: "" });
          window.scrollTo({ top: 0 });
        }}
      />
    );

  if (step === "track")
    return (
      <div className="mx-auto max-w-[560px] px-5 pb-24 pt-20">
        <button type="button" onClick={() => setStep("intro")} aria-label="뒤로" className="mb-3 text-[1.4rem] text-ivory">‹</button>
        <StepBar k={1} n={4} />
        <h2 className="font-display mt-6 text-[1.5rem] font-bold leading-snug text-ivory">어떤 사이의 대화예요?</h2>
        <p className="mt-1.5 text-[0.92rem] text-ivory-dim">하나만 골라 주세요. 사이에 맞춰 읽는 관점이 달라져요.</p>
        {/* 11/29 운영자 지시(청월당 구성): 6칸 카드 · 한 번 누르면 바로 다음 */}
        <div className="mt-6 grid grid-cols-2 gap-3">
          {(
            [
              ["on", "lover", "연인", "서운함이 쌓인 대화", "/wolhwa/seoa/set/card_heart.webp"],
              ["on", "some", "썸", "그 사람 신호의 가능성", "/wolhwa/seoa/set/finger_lip.webp"],
              ["ex", "ex", "헤어진 사이", "연락해도 될지, 보낼 문장", "/wolhwa/seoa/set/letter_read.webp"],
              ["on", "crush", "짝사랑", "내가 더 기울어 있을 때", "/wolhwa/seoa/set/chin_rest.webp"],
              ["on", "lost", "뜸해진 사이", "연락이 줄어든 흐름", "/wolhwa/seoa/set/window_back.webp"],
              ["on", "", "다른 사이", "친구 · 가족 · 그 밖", "/wolhwa/seoa/set/crystal_ball.webp"],
            ] as const
          ).map(([k, rel, t, sub, img]) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTrack(k);
                setAnswers((a) => {
                  const n = { ...a };
                  if (rel) n.rel = rel;
                  else delete n.rel;
                  return n;
                });
                setRelFixed(!!rel);
                sendSiteEvent("chat_ctx", { step: `track_${rel || "other"}` });
                setStep("file");
                window.scrollTo({ top: 0 });
              }}
              className="flex flex-col items-center rounded-2xl border border-white/10 bg-white/[0.04] px-3 pb-4 pt-3 text-center active:scale-[0.98] active:border-[#e46b8a]"
            >
              {/* 11/30 운영자 요청: 6칸 모두 서아 · 같은 방 배경 · 얼굴 위치 맞춤 */}
              <img src={img} alt="" className="h-24 w-24 rounded-2xl object-cover object-[50%_12%] ring-1 ring-white/10" />
              <span className="mt-3 text-[1rem] font-bold text-ivory">{t}</span>
              <span className="mt-1 text-[0.74rem] leading-snug text-ivory-dim">{sub}</span>
            </button>
          ))}
        </div>
        <p className="mt-6 text-center text-[0.8rem] text-ivory-dim">
          결과 예시 보기 ·{" "}
          <Link href="/chat/sample" className="text-[#e46b8a] underline underline-offset-4">이어지는 사이</Link>
          {" "}·{" "}
          <Link href="/chat/sample?track=ex" className="text-[#e46b8a] underline underline-offset-4">헤어진 사이</Link>
        </p>
      </div>
    );

  if (step === "ctx") {
    /* 11/28 두 갈래: 헤어진 사이를 골랐으면 '어떤 사이' 질문은 건너뛰고, 이어지는 사이면 '헤어진 연인' 보기는 뺌 */
    const ctxQs = FILE_CTX_QUESTIONS.filter((x) => !(x.id === "rel" && (track === "ex" || relFixed))).map((x) =>
      x.id === "rel" && track === "on" ? { ...x, options: x.options.filter((o) => o.v !== "ex") } : x
    );
    const q = ctxQs[Math.min(ci, ctxQs.length - 1)];
    const done = (skipped: boolean) => {
      sendSiteEvent("chat_ctx", { step: skipped ? `skip${ci + 1}` : "done" });
      setStep("free");
      sendSiteEvent("preview_view", { order: "" });
      window.scrollTo({ top: 0 });
    };
    const pickCtx = (v: string) => {
      setAnswers((a) => ({ ...a, [q.id]: v }));
      if (ci + 1 < ctxQs.length) setCi(ci + 1);
      else done(false);
    };
    return (
      <div className="mx-auto max-w-[560px] px-5 pb-24 pt-24">
        <p className="text-[0.74rem] tracking-[0.2em] text-gold">2단계 · 상황 알려주기 (선택)</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-soft">
          <div className="h-full bg-gradient-to-r from-[#8a2442] to-[#e46b8a] transition-all duration-500" style={{ width: `${((ci + 1) / ctxQs.length) * 100}%` }} />
        </div>
        <p className="mt-5 text-[0.78rem] text-ivory-dim">
          {ci + 1} / {ctxQs.length} · 답해 주시면 리포트가 내 상황에 더 맞춰져요
        </p>
        <SplitWords key={q.id} as="h2" className="font-display mt-2 block text-[1.5rem] font-bold leading-snug text-ivory" text={q.q} />
        <InView key={`c-${q.id}`} className="mt-6 flex flex-col gap-2.5">
          {q.options.map((o, oi) => (
            <button
              key={o.v}
              type="button"
              onClick={() => pickCtx(o.v)}
              style={{ ["--i" as string]: oi * 0.25 }}
              className={`fx-pop rounded-xl border px-4 py-4 text-left text-[0.95rem] transition-colors active:scale-[0.99] ${answers[q.id] === o.v ? "border-[#e46b8a] bg-[#e46b8a]/10 text-ivory" : "border-gold-dim bg-ink-soft text-ivory"}`}
            >
              {o.label}
            </button>
          ))}
        </InView>
        <div className="mt-6 flex items-center justify-between text-[0.84rem] text-ivory-dim">
          {ci > 0 ? (
            <button type="button" onClick={() => setCi(ci - 1)} className="underline underline-offset-4">
              이전
            </button>
          ) : (
            <span />
          )}
          <button type="button" onClick={() => done(true)} className="underline underline-offset-4">
            건너뛰고 무료 결과 보기 ›
          </button>
        </div>
      </div>
    );
  }

  if (step === "quiz") {
    const q = CHAT_QUESTIONS[qi];
    return (
      <div className="mx-auto max-w-[560px] px-5 pb-24 pt-24">
        <div className="h-1.5 overflow-hidden rounded-full bg-ink-soft">
          <div className="h-full bg-gradient-to-r from-[#8a2442] to-[#e46b8a] transition-all duration-500" style={{ width: `${((qi + 1) / CHAT_QUESTIONS.length) * 100}%` }} />
        </div>
        <p className="mt-6 text-[0.78rem] text-gold">
          {qi + 1} / {CHAT_QUESTIONS.length}
        </p>
        <SplitWords key={q.id} as="h2" className="font-display mt-2 block text-[1.55rem] font-bold leading-snug text-ivory" text={q.q} />
        <InView key={`o-${q.id}`} className="mt-6 flex flex-col gap-2.5">
          {q.options.map((o, oi) => (
            <button
              key={o.v}
              type="button"
              onClick={() => pick(o.v)}
              style={{ ["--i" as string]: oi * 0.25 }}
              className={`fx-pop rounded-xl border px-4 py-4 text-left text-[0.95rem] transition-colors active:scale-[0.99] ${answers[q.id] === o.v ? "border-[#e46b8a] bg-[#e46b8a]/10 text-ivory" : "border-gold-dim bg-ink-soft text-ivory"}`}
            >
              {o.label}
            </button>
          ))}
        </InView>
        {qi > 0 && (
          <button type="button" onClick={() => setQi(qi - 1)} className="mt-6 text-[0.84rem] text-ivory-dim underline underline-offset-4">
            이전 질문
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[560px] px-5 pb-28 pt-24">
      {mode === "file" && fileData && (
        <>
          {/* 11/29 청월당 구성: 숫자는 앞의 '숫자 이야기'에서 이미 봄 — 여기선 다시 보기만 */}
          <p className="text-[0.8rem] text-ivory-dim">숫자는 여기까지 · 이제 해석</p>
          <h2 className="font-display mt-1.5 text-[1.5rem] font-bold leading-snug text-ivory">여기서부터가 진짜예요</h2>
          <p className="mt-2 text-[0.9rem] leading-[1.75] text-ivory-dim">숫자 뒤에 있는 이야기, 서아가 대화 전체를 읽고 풀어 드려요.</p>
          <button type="button" onClick={() => { setStep("story"); window.scrollTo({ top: 0 }); }} className="mt-3 text-[0.84rem] text-[#e46b8a] underline underline-offset-4">
            숫자 이야기 다시 보기
          </button>
          <div className={`${card} mt-4`}>
            <p className="text-[0.8rem] font-semibold text-gold">해석 리포트에서 이어서 열리는 것</p>
            <ul className="mt-2 flex flex-col gap-1.5 text-[0.9rem] text-ivory">
              {FILE_LOCKED.map((t) => (
                <li key={t}>🔒 {t}</li>
              ))}
            </ul>
            <p className="mt-3 text-[0.78rem] leading-[1.7] text-ivory-dim">서아가 대화 전체를 읽고, 위 숫자가 왜 그렇게 나왔는지 실제 대화를 근거로 풀어 드려요.</p>
          </div>
          {/* 11/3 — 숫자는 어디서나 나와요. 돈을 낼 이유 = '그래서 뭘 보내야 하는지' (결과 예시 일부를 먼저 보여줌) */}
          <div className={`${card} mt-4`}>
            <p className="text-[0.8rem] font-semibold text-gold">숫자 다음, 리포트가 답하는 것 · 결과 예시</p>
            <p className="mt-2 text-[0.92rem] font-semibold text-ivory">“그래서 지금 뭘 보내야 해?”</p>
            <div className="mt-2 rounded-2xl rounded-tr-md bg-[#fee500] px-4 py-2.5 text-[0.9rem] text-[#1a1215]">그때 말한 전시 이번 주까지래, 생각나서 ㅎㅎ</div>
            <p className="mt-1.5 text-[0.78rem] leading-[1.6] text-ivory-dim">의도 · 부담 없는 정보형 — 답하기 쉬움 · 예상 반응 · 짧더라도 답장이 올 가능성이 높은 문장</p>
            <p className="mt-2 select-none text-[0.84rem] text-ivory-dim blur-[4px]" aria-hidden>오늘 비 온대 우산 챙겨! · 챙김형 — 짧게 끝내기</p>
            <Link href="/chat/sample" className="mt-3 inline-block text-[0.84rem] text-[#e46b8a] underline underline-offset-4">결과 예시 전체 보기 →</Link>
          </div>
        </>
      )}
      {free && (
        <>
          <p className="text-[0.74rem] tracking-[0.2em] text-gold">무료 결과 · 대화 유형</p>
          <SplitWords as="h2" className="font-display mt-2 block text-[1.7rem] font-bold leading-snug" wordClassName="fx-shine" text={free.name} />
          <p className="mt-1 text-[0.92rem] text-[#e46b8a]">{free.line}</p>
          <p className="mt-4 text-[0.95rem] leading-[1.9] text-ivory">{free.desc}</p>
          <ShareTypeButton typeKey={free.key} typeName={free.name} />
          <div className={`${card} mt-6`}>
            <p className="text-[0.8rem] font-semibold text-gold">지금은 이것만 하지 마세요</p>
            <ul className="mt-2 flex flex-col gap-2.5">
              {free.avoid.map((a) => (
                <li key={a.what}>
                  <p className="text-[0.93rem] font-medium text-ivory">✕ {a.what}</p>
                  <p className="mt-0.5 text-[0.82rem] leading-[1.7] text-ivory-dim">{a.why}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className={`${card} mt-4`}>
            <p className="text-[0.8rem] font-semibold text-gold">실제 캡처를 올리면 이어서 열리는 것</p>
            <ul className="mt-2 flex flex-col gap-1.5 text-[0.9rem] text-ivory">
              {CHAT_LOCKED_ITEMS.map((t) => (
                <li key={t}>🔒 {t}</li>
              ))}
            </ul>
            <p className="mt-3 text-[0.78rem] leading-[1.7] text-ivory-dim">
              지금 결과는 고르신 답만으로 본 유형이에요. 실제 대화를 읽으면 유형이 바뀌기도 해요.
            </p>
          </div>
        </>
      )}

      <div className="mt-8 flex flex-col gap-2.5">
        {/* 11/29 대표 결정: 결제 팝업 시안과 같은 3단 구성 (취소선 = 따로 살 때 실제 금액 합계) */}
        {([
          ["chat", "카톡 해석 리포트", CHAT_PRICE_KRW, 0, mode === "file" ? "그 사람 마음 해석 · 보내면 안 되는 문장 · 다음 메시지 3개" : "캡처 최대 10장 · 결과 + 다음 메시지 예시 3개", ""],
          ["chat_bundle", "카톡 분석 + 재회 분석", CHAT_BUNDLE_PRICE_KRW, RITUAL_REGULAR_PRICE_KRW + CHAT_PRICE_KRW, "내 사연으로 쓴 재회 분석(편지·리추얼·21일 가이드)까지", "추천"],
          ["chat_all", "전부 받기 패키지", CHAT_ALL_PRICE_KRW, RITUAL_REGULAR_PRICE_KRW + CHAT_PRICE_KRW + BOOK_PRICE_KRW, "카톡 분석 + 재회 분석 + 120쪽 심층 리포트", ""],
        ] as const).map(([k, t, p, reg, d, badge]) => {
          const on = product === k;
          const off = reg > p ? Math.round((1 - p / reg) * 100) : 0;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setProduct(k)}
              aria-pressed={on}
              className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-4 text-left ${on ? "border-[#e46b8a] bg-[#e46b8a]/10" : "border-gold-dim/60 bg-ink-soft"}`}
            >
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-[#e46b8a]" : "border-white/30"}`}>
                {on && <span className="h-3 w-3 rounded-full bg-[#e46b8a]" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  {badge && <span className="rounded-full bg-[#e46b8a]/20 px-2 py-0.5 text-[0.7rem] font-bold text-[#ff8fab]">{badge}</span>}
                  <span className="text-[0.95rem] font-semibold text-ivory">{t}</span>
                </span>
                <span className="mt-1 block text-[0.78rem] leading-snug text-ivory-dim">{d}</span>
              </span>
              <span className="shrink-0 text-right">
                {off > 0 && (
                  <span className="block whitespace-nowrap text-[0.74rem]">
                    <b className="text-[#ff8fab]">{off}%</b> <s className="text-white/40">{won(reg)}</s>
                  </span>
                )}
                <span className="font-display block whitespace-nowrap text-[1.15rem] text-[#e46b8a]">{won(p)}</span>
              </span>
            </button>
          );
        })}
        <p className="text-center text-[0.76rem] text-ivory-dim">1회 결제 · 정기결제 없음 · 결과 30일 열람</p>
      </div>

      {step === "free" ? (
        <button type="button" className={`${btn} mt-6`} onClick={() => { setStep("form"); sendSiteEvent("chat_form", { step: mode }); }}>
          {mode === "file" ? "해석 리포트 받기" : "캡처 올리고 분석받기"}
        </button>
      ) : (
        <div className={`${card} mt-6 flex flex-col gap-3`}>
          <label className="text-[0.82rem] text-ivory-dim">
            결과에서 불러 드릴 이름 (선택 · 별명도 좋아요)
            <input value={name} autoComplete="nickname" onChange={(e) => setName(e.target.value)} maxLength={20} className="mt-1 h-12 w-full rounded-xl border border-gold-dim bg-ink px-3 text-ivory" />
          </label>
          <label className="text-[0.82rem] text-ivory-dim">
            상대를 부를 호칭 (실명 대신, 예: 그 사람 · 그 애 · J)
            <input value={partnerLabel} onChange={(e) => setPartnerLabel(e.target.value)} maxLength={12} placeholder="그 사람" className="mt-1 h-12 w-full rounded-xl border border-gold-dim bg-ink px-3 text-ivory" />
          </label>
          <label className="text-[0.82rem] text-ivory-dim">
            결과 받을 이메일 (결과 링크를 보내 드려요)
            <input type="email" inputMode="email" autoComplete="email" placeholder="example@naver.com" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 h-12 w-full rounded-xl border border-gold-dim bg-ink px-3 text-ivory" />
          </label>
          <label className="text-[0.82rem] text-ivory-dim">
            출생연도 (만 14세 이상 확인용)
            <select value={birthYear} onChange={(e) => setBirthYear(e.target.value)} className="mt-1 h-12 w-full rounded-xl border border-gold-dim bg-ink px-3 text-ivory">
              <option value="">선택해 주세요</option>
              {Array.from({ length: 60 }, (_, i) => thisYear - 10 - i).map((y) => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </select>
          </label>
          {under14 && <p className="text-[0.82rem] text-thread">만 14세 미만은 결제할 수 없어요. 무료 결과까지만 볼 수 있어요.</p>}
          {minor && !under14 && (
            <label className="flex gap-2 text-[0.82rem] leading-[1.7] text-ivory">
              <input type="checkbox" checked={guardianOk} onChange={(e) => setGuardianOk(e.target.checked)} className="mt-1 shrink-0" />
              <span className="min-w-0">만 19세 미만이에요. 보호자(법정대리인)에게 결제 동의를 받았어요. 동의 없이 결제하면 보호자가 결제를 취소할 수 있어요.</span>
            </label>
          )}
          <label className="flex gap-2 text-[0.82rem] leading-[1.7] text-ivory">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 shrink-0" />
            <span className="min-w-0">
              올린 대화(파일·캡처)는 분석에만 쓰이고 분석 직후 삭제되는 것, 결과는 대화 패턴을 바탕으로 한 참고 의견이라는 것에 동의해요. (
              <Link href="/privacy" className="underline">개인정보처리방침</Link> · <Link href="/refund" className="underline">환불정책</Link>)
            </span>
          </label>
          <label className="flex gap-2 text-[0.8rem] leading-[1.7] text-ivory-dim">
            <input type="checkbox" checked={marketingOk} onChange={(e) => setMarketingOk(e.target.checked)} className="mt-1 shrink-0" />
            <span>(선택) 월하연 소식 메일 받기</span>
          </label>
          {err && <p className="text-[0.84rem] text-thread">{err}</p>}
          <button type="button" className={btn} disabled={busy || under14} onClick={submit}>
            {busy ? "준비하는 중…" : mode === "file" ? "다음: 결제하기" : "다음: 캡처 올리기"}
          </button>
        </div>
      )}
      {/* 11/27 운영자 요청: 무료 결과(미리보기) 아래 — 카톡 분석 후기 · SNS·유튜브 · 칼럼 */}
      {step === "free" && (
        <div className="-mx-5">
          <PreviewExtras kind="chat" />
        </div>
      )}
    </div>
  );
}
