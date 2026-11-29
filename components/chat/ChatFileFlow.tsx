"use client";

/**
 * 대화 내보내기 파일 → 휴대폰 안에서 숫자 분석(무료, 서버 전송 없음) → 미리보기
 */
import { useEffect, useRef, useState } from "react";
import TempChart from "@/components/chat/TempChart";
import InView from "@/components/fx/InView";
import CountUp from "@/components/fx/CountUp";
import { SeoaBubble } from "@/components/chat/Seoa";
import { StepBar } from "@/components/chat/FlowV2";
import { parseChatExport, participants, analyzeChat, type Msg, type ChatStats } from "@/lib/chat/kakao-parse";
import { listZip, readZipText, zipSupported, type ZipEntry } from "@/lib/chat/zip-read";

const GUIDE: [string, string[]][] = [
  ["안드로이드 카톡", ["대화방 오른쪽 위 ≡ 메뉴", "오른쪽 아래 톱니바퀴(채팅방 설정)", "대화 내용 내보내기 → 텍스트만 보내기", "'내 파일에 저장' 또는 '파일' 앱에 저장"]],
  ["아이폰 카톡", ["대화방 오른쪽 위 ≡ 메뉴", "오른쪽 아래 톱니바퀴(채팅방 설정)", "대화 내보내기 → 텍스트 메시지만 보내기", "'파일에 저장' 선택"]],
  ["PC 카톡", ["대화방 오른쪽 위 ≡ 메뉴", "대화 내용 → 대화 내보내기", ".txt 파일로 저장"]],
  ["인스타그램 DM", ["설정 → 계정 센터 → 내 정보 및 권한", "내 정보 다운로드 → 정보 일부 → 메시지만 선택", "형식 JSON · 미디어 화질 낮음으로 요청", "메일로 온 .zip 파일을 그대로 올리기 (압축 안 풀어도 돼요)"]],
];

/* 11/29 청월당 구성: '내보내는 방법 보기' 한 장씩 넘기는 안내 (기기별) */
const STEPS: Record<string, [string, string][]> = {
  "안드로이드 카톡": [
    ["카톡에서 대화방 열기", "분석하고 싶은 그 사람과의 1:1 대화방에 들어가요."],
    ["오른쪽 위 ≡ 메뉴", "화면 오른쪽 위의 줄 세 개(≡)를 눌러요."],
    ["톱니바퀴 누르기", "열린 메뉴 맨 아래 오른쪽 톱니바퀴(채팅방 설정)를 눌러요."],
    ["대화 내용 내보내기", "설정 아래쪽 '대화 내용 내보내기'를 눌러요."],
    ["텍스트만 보내기", "'텍스트만 보내기'를 골라요. 사진·영상은 필요 없어요."],
    ["내 파일에 저장", "'내 파일에 저장(또는 기기에 저장)'을 고르면 휴대폰에 .txt 파일이 생겨요."],
    ["이 화면으로 돌아오기", "다시 이 화면으로 와서 [파일 업로드]를 눌러요."],
    ["방금 저장한 파일 고르기", "Download(다운로드) 또는 KakaoTalk 폴더의 .txt 파일을 고르면 끝이에요."],
  ],
  "아이폰 카톡": [
    ["카톡에서 대화방 열기", "분석하고 싶은 그 사람과의 1:1 대화방에 들어가요."],
    ["오른쪽 위 ≡ 메뉴", "화면 오른쪽 위의 줄 세 개(≡)를 눌러요."],
    ["톱니바퀴 누르기", "열린 메뉴 맨 아래 오른쪽 톱니바퀴(채팅방 설정)를 눌러요."],
    ["대화 내보내기", "설정 아래쪽 '대화 내보내기'를 눌러요."],
    ["텍스트 메시지만 보내기", "'텍스트 메시지만 보내기'를 골라요."],
    ["파일에 저장", "공유 화면을 위로 올려 '파일에 저장'을 누르고, '나의 iPhone'에 저장해요."],
    ["이 화면으로 돌아오기", "다시 이 화면으로 와서 [파일 업로드]를 눌러요."],
    ["방금 저장한 파일 고르기", "'찾아보기 → 나의 iPhone'에서 방금 저장한 파일(.txt 또는 .zip)을 골라요."],
  ],
  "PC 카톡": [
    ["PC 카톡에서 대화방 열기", "그 사람과의 1:1 대화방 창을 열어요."],
    ["오른쪽 위 ≡ 메뉴", "대화방 창 오른쪽 위의 ≡ 메뉴를 눌러요."],
    ["대화 내용 → 대화 내보내기", "'대화 내용' 안의 '대화 내보내기'를 눌러요."],
    ["텍스트 파일로 저장", "바탕화면처럼 찾기 쉬운 곳에 .txt 파일로 저장해요."],
    ["이 화면에서 업로드", "이 화면의 [파일 업로드]를 누르고 저장한 파일을 고르면 끝이에요."],
  ],
  "인스타그램 DM": [
    ["설정 → 계정 센터", "인스타 프로필 ≡ → 설정 → 계정 센터로 들어가요."],
    ["내 정보 다운로드", "'내 정보 및 권한 → 내 정보 다운로드'를 눌러요."],
    ["정보 일부 → 메시지", "'정보 일부'에서 '메시지'만 골라요."],
    ["형식 JSON", "형식은 JSON, 미디어 화질은 낮음으로 요청해요."],
    ["메일로 온 .zip 올리기", "준비 메일이 오면 .zip을 받아 압축을 풀지 말고 그대로 올려요."],
  ],
};

function HowModal({ device, onClose }: { device: string; onClose: () => void }) {
  const list = STEPS[device] ?? STEPS["안드로이드 카톡"];
  const [i, setI] = useState(0);
  const [t, d] = list[i];
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 sm:items-center" onClick={onClose}>
      <div className="paper w-full max-w-[480px] rounded-t-3xl bg-[#fbf8f4] px-6 pb-7 pt-6 text-[#1a1215] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="text-[0.82rem] font-semibold text-[#8a2442]">{device.replace(" 카톡", "")} 카톡 · {i + 1}/{list.length}</p>
          <button type="button" onClick={onClose} aria-label="닫기" className="text-[1.3rem] text-[#6b5e62]">✕</button>
        </div>
        <div className="mx-auto mt-5 flex h-[270px] w-[150px] flex-col overflow-hidden rounded-[26px] border-[5px] border-[#1a1215] bg-[#b2c7d9]">
          <div className="flex h-7 items-center justify-between bg-[#a5bccf] px-2.5 text-[0.6rem] text-[#3f4b56]">
            <span>‹</span>
            <span className="font-semibold">그 사람</span>
            <span className={i === 1 ? "rounded bg-[#e46b8a] px-1 font-bold text-white" : ""}>≡</span>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-3 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e46b8a] text-[1.15rem] font-black text-white">{i + 1}</span>
            <span className="text-[0.74rem] font-bold leading-snug text-[#1a1215]">{t}</span>
          </div>
        </div>
        <p className="mt-5 text-center text-[1.05rem] font-bold">{t}</p>
        <p className="mt-1.5 min-h-[3.2em] text-center text-[0.88rem] leading-[1.65] text-[#6b5e62]">{d}</p>
        <div className="mt-3 flex justify-center gap-1.5">
          {list.map((_, k) => (
            <span key={k} className={`h-1.5 rounded-full ${k === i ? "w-5 bg-[#8a2442]" : "w-1.5 bg-[#d9cfd2]"}`} />
          ))}
        </div>
        <div className="mt-5 flex gap-2.5">
          <button type="button" onClick={i ? () => setI(i - 1) : onClose} className="min-h-12 w-[32%] rounded-full border border-[#d9cfd2] text-[0.95rem]">{i ? "이전" : "닫기"}</button>
          <button type="button" onClick={() => (i < list.length - 1 ? setI(i + 1) : onClose())} className="min-h-12 flex-1 rounded-full bg-[#1a1215] text-[0.95rem] font-bold text-white">
            {i < list.length - 1 ? "다음" : "알겠어요"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* 11/29: 메일로 보내기 — 기기별 단계 */
const MAIL_GUIDE: Record<string, string[]> = {
  "안드로이드 카톡": ["대화방 오른쪽 위 ≡ 메뉴 → 톱니바퀴(채팅방 설정)", "대화 내용 내보내기 → 텍스트만 보내기", "공유 화면에서 Gmail · 메일 앱 고르기", "받는 사람에 위 주소 붙여 넣고 보내기"],
  "아이폰 카톡": ["대화방 오른쪽 위 ≡ 메뉴 → 톱니바퀴(채팅방 설정)", "대화 내보내기 → 텍스트 메시지만 보내기", "공유 화면에서 메일 · Gmail 고르기", "받는 사람에 위 주소 붙여 넣고 보내기"],
  "PC 카톡": ["대화방 ≡ 메뉴 → 대화 내용 → 대화 내보내기 (.txt 저장)", "메일을 새로 쓰고 받는 사람에 위 주소 넣기", "저장한 .txt 파일을 첨부해서 보내기"],
  "인스타그램 DM": ["메일로 온 '내 정보 다운로드' .zip 메일을 열기", "전달 → 받는 사람에 위 주소 넣고 보내기"],
};

/** 11/29 운영자 요청(청월당 비교): 1회용 주소로 메일을 보내면 화면이 알아서 넘어감. 숫자 분석은 그대로 휴대폰 안에서. */
/** 11/29: 메일로 보내기는 Resend 수신 주소 설정 전까지 숨김 (설정 후 true) */
const MAIL_READY = false;

function MailInbox({ device, setDevice, onFiles }: { device: string; setDevice: (d: string) => void; onFiles: (f: File[]) => void }) {
  const onFilesRef = useRef(onFiles);
  onFilesRef.current = onFiles;
  const [box, setBox] = useState<{ token: string; address: string } | null>(null);
  const [state, setState] = useState<"making" | "wait" | "got" | "off" | "expired">("making");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let stop = false;
    fetch("/api/chat/inbox", { method: "POST" })
      .then((r) => r.json())
      .then((j) => {
        if (stop) return;
        if (j?.ok) {
          setBox({ token: j.token, address: j.address });
          setState("wait");
        } else setState("off");
      })
      .catch(() => !stop && setState("off"));
    return () => {
      stop = true;
    };
  }, []);
  useEffect(() => {
    if (!box || state !== "wait") return;
    let stop = false;
    const tick = async () => {
      if (stop || document.hidden) return;
      const j = await fetch(`/api/chat/inbox?t=${box.token}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (stop || !j) return;
      if (j.expired) return setState("expired");
      if (j.ready && Array.isArray(j.files)) {
        stop = true;
        setState("got");
        const files: File[] = [];
        for (const f of j.files as { name: string; url: string }[]) {
          const blob = await fetch(f.url).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
          if (blob) files.push(new File([blob], f.name));
        }
        fetch(`/api/chat/inbox?t=${box.token}`, { method: "DELETE" }).catch(() => {});
        if (files.length) onFilesRef.current(files);
        else setState("wait");
      }
    };
    const id = setInterval(tick, 3000);
    const onVis = () => tick();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [box, state]);
  const copy = async () => {
    if (!box) return;
    try {
      await navigator.clipboard.writeText(box.address);
    } catch {
      const t = document.createElement("textarea");
      t.value = box.address;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  if (state === "off")
    return <p className="mt-4 rounded-2xl bg-black/25 px-4 py-4 text-[0.86rem] leading-[1.7] text-ivory-dim">지금은 메일 받기를 준비 중이에요. 위의 &apos;파일 올리기&apos;로 진행해 주세요.</p>;
  return (
    <div className="mt-4 rounded-2xl border border-[#e46b8a]/40 bg-ink-soft px-4 py-4">
      <p className="text-[0.76rem] text-[#ff8fab]">나만의 1회용 받는 주소</p>
      <p className="mt-1 break-all font-mono text-[0.95rem] font-semibold text-ivory">{box ? box.address : "주소 만드는 중…"}</p>
      <button type="button" onClick={copy} disabled={!box} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-full bg-[#e46b8a] text-[0.95rem] font-bold text-white disabled:opacity-50">
        {copied ? "복사했어요 ✓" : "주소 복사"}
      </button>
      <p className="mt-3 flex items-center justify-center gap-2 text-[0.8rem] text-ivory-dim">
        {state === "got" ? (
          "도착했어요! 휴대폰 안에서 읽는 중…"
        ) : state === "expired" ? (
          "주소가 만료됐어요. 새로고침해서 다시 받아 주세요."
        ) : (
          <>
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#ff8fab]" />
            메일 기다리는 중 · 도착하면 이 화면이 알아서 넘어가요
          </>
        )}
      </p>
      <ol className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-4">
        {(MAIL_GUIDE[device] ?? MAIL_GUIDE["안드로이드 카톡"]).map((st, i) => (
          <li key={st} className="flex items-start gap-2.5 text-[0.84rem] leading-[1.6] text-ivory">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e46b8a]/20 text-[0.72rem] font-bold text-[#ff8fab]">{i + 1}</span>
            {st}
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {Object.keys(MAIL_GUIDE).map((k) => (
          <button key={k} type="button" onClick={() => setDevice(k)} className={`rounded-full px-3 py-1.5 text-[0.76rem] ${device === k ? "bg-ivory font-semibold text-ink" : "border border-white/15 text-ivory-dim"}`}>
            {k.replace(" 카톡", "")}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[0.74rem] leading-[1.6] text-ivory-dim">메일로 보낸 파일은 이 화면으로 옮기는 동안만 잠깐 보관하고 바로 지워요 (늦어도 2시간 뒤 자동 삭제). 숫자 계산은 휴대폰 안에서 해요.</p>
    </div>
  );
}

interface Room {
  kind: "kakao" | "ig";
  title: string;
  size: number;
  parts: (() => Promise<string>)[];
}

/* 인스타 폴더 이름 "minsu_1234567890" → "minsu" */
function igTitle(dir: string): string {
  const seg = dir.replace(/\/$/, "").split("/").pop() ?? "";
  return seg.replace(/_\d{6,}$/, "") || "인스타그램 DM";
}

/* 인스타 message_1.json, message_2.json … 을 한 대화로 합치기 */
function mergeIg(texts: string[]): Msg[] {
  const all: unknown[] = [];
  for (const t of texts) {
    try {
      const j = JSON.parse(t) as { messages?: unknown[] };
      if (Array.isArray(j.messages)) all.push(...j.messages);
    } catch {
      /* 깨진 조각은 건너뜀 */
    }
  }
  return parseChatExport(JSON.stringify({ messages: all }));
}

export interface FileReady {
  msgs: Msg[];
  meName: string;
  partnerName: string;
  stats: ChatStats;
}

function fmtMin(m: number | null): string {
  if (m === null) return "-";
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}시간 ${m % 60 ? `${m % 60}분` : ""}`.trim() : `${Math.round(h / 24)}일`;
}

export default function ChatFileFlow({ onReady, onQuiz, onBack }: { onReady: (r: FileReady) => void; onQuiz: () => void; onBack?: () => void }) {
  const [how, setHow] = useState(false);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [people, setPeople] = useState<{ name: string; count: number }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>("안드로이드 카톡");
  const [via, setVia] = useState<"file" | "mail">("file");
  useEffect(() => {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/i.test(ua)) setOpen("아이폰 카톡");
    else if (!/Android|Mobile/i.test(ua)) setOpen("PC 카톡");
  }, []);
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [reading, setReading] = useState(false);

  /* 11/29 청월당 구성: '나는 누구' 묻지 않음 — 카톡 파일 첫 줄 "OOO 님과 카카오톡 대화"의 OOO = 그 사람 */
  const applyMsgs = (m: Msg[], hint?: string) => {
    const p = participants(m);
    if (m.length < 10 || p.length < 2) {
      setErr("대화를 읽지 못했어요. 카톡 '대화 내보내기' 파일이나 인스타그램 DM(.zip)인지 확인해 주세요.");
      return false;
    }
    const two = p.slice(0, 2);
    const third = p[2]?.count ?? 0;
    const hit = hint ? two.find((x) => x.name === hint.trim()) : undefined;
    if (hit && third * 20 < two[1].count) {
      const me = two.find((x) => x !== hit)!.name;
      const stats = analyzeChat(m, me);
      if (stats) {
        onReady({ msgs: m, meName: me, partnerName: stats.partnerName, stats });
        return true;
      }
    }
    setRooms(null);
    setMsgs(m);
    setPeople(p.slice(0, 6));
    return true;
  };

  const openRoom = async (r: Room) => {
    setErr(null);
    setReading(true);
    try {
      const texts = await Promise.all(r.parts.map((x) => x()));
      const head = r.kind === "kakao" ? /^\uFEFF?\s*(.+?) 님과 카카오톡 대화/m.exec(texts[0].slice(0, 400))?.[1] : undefined;
      applyMsgs(r.kind === "ig" ? mergeIg(texts) : parseChatExport(texts[0]), head);
    } catch {
      setErr("파일을 여는 중에 문제가 생겼어요. 압축을 풀어 대화 파일만 올려 주세요.");
    } finally {
      setReading(false);
    }
  };

  /* 11/28: 여러 파일 · .zip(카톡 내보내기, 인스타 내 정보 다운로드) 지원 — 모두 휴대폰 안에서만 */
  const onFiles = async (list: FileList | File[] | null) => {
    setErr(null);
    const files = list ? Array.from(list) : [];
    if (!files.length) return;
    setReading(true);
    try {
      const found: Room[] = [];
      const igDirs = new Map<string, Room>();
      for (const f of files) {
        if (/\.zip$/i.test(f.name) || f.type.includes("zip")) {
          if (!zipSupported()) throw new Error("이 브라우저는 압축 파일을 열 수 없어요. 압축을 풀어 안의 대화 파일을 올려 주세요.");
          let ents: ZipEntry[];
          try {
            ents = await listZip(f);
          } catch {
            throw new Error("압축 파일을 열지 못했어요. 압축을 풀어 안의 대화 파일을 올려 주세요.");
          }
          for (const e of ents) {
            const base = e.name.split("/").pop() ?? e.name;
            if (base.startsWith(".") || e.name.includes("__MACOSX")) continue;
            if (/^message_\d+\.json$/i.test(base)) {
              const dir = e.name.slice(0, e.name.length - base.length);
              const room = igDirs.get(dir) ?? { kind: "ig" as const, title: igTitle(dir), size: 0, parts: [] };
              room.parts.push(() => readZipText(f, e));
              room.size += e.usize;
              igDirs.set(dir, room);
            } else if (/\.(txt|csv)$/i.test(base) && e.usize > 200 && e.usize < 60 * 1024 * 1024) {
              found.push({ kind: "kakao", title: base.replace(/\.(txt|csv)$/i, ""), size: e.usize, parts: [() => readZipText(f, e)] });
            }
          }
        } else {
          if (f.size > 60 * 1024 * 1024) throw new Error("파일이 너무 커요. '텍스트만' 내보내기로 다시 받아 주세요.");
          if (/^message_\d+\.json$/i.test(f.name)) {
            const room = igDirs.get("") ?? { kind: "ig" as const, title: "인스타그램 DM", size: 0, parts: [] };
            room.parts.push(() => f.text());
            room.size += f.size;
            igDirs.set("", room);
          } else {
            found.push({ kind: /\.json$/i.test(f.name) ? "ig" : "kakao", title: f.name, size: f.size, parts: [() => f.text()] });
          }
        }
      }
      found.push(...igDirs.values());
      found.sort((a, b) => b.size - a.size);
      if (!found.length) throw new Error("압축 파일 안에서 대화를 찾지 못했어요. 카톡 내보내기 파일이나 인스타 DM(JSON)인지 확인해 주세요.");
      if (found.length === 1) {
        setReading(false);
        return openRoom(found[0]);
      }
      setRooms(found.slice(0, 40));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "파일을 읽지 못했어요.");
    } finally {
      setReading(false);
    }
  };

  const pickMe = (meName: string) => {
    if (!msgs) return;
    const stats = analyzeChat(msgs, meName);
    if (!stats) return setErr("두 사람의 대화가 10개보다 적어요.");
    onReady({ msgs, meName, partnerName: stats.partnerName, stats });
  };

  const dev = open ?? "안드로이드 카톡";
  return (
    <div className="mx-auto max-w-[560px] px-5 pb-24 pt-20">
      {how && <HowModal device={dev} onClose={() => setHow(false)} />}
      {onBack && (
        <button type="button" onClick={msgs ? () => setMsgs(null) : onBack} aria-label="뒤로" className="mb-3 text-[1.4rem] text-ivory">‹</button>
      )}
      <StepBar k={2} n={4} />
      <h2 className="font-display mt-6 text-[1.5rem] font-bold leading-snug text-ivory">{msgs ? "어느 쪽이 나예요?" : "카톡 파일을 올려 주세요"}</h2>
      <p className="mt-1.5 text-[0.92rem] text-ivory-dim">{msgs ? "파일 이름으로 알아보지 못했어요. 내 이름을 한 번만 눌러 주세요." : "대화 내보내기로 저장한 파일 하나면 돼요."}</p>
      {!msgs ? (
        <>
          {MAIL_READY && <div className="mt-5 grid grid-cols-2 gap-1 rounded-full bg-black/30 p-1 text-[0.86rem]">
            {(
              [
                ["file", "파일 올리기"],
                ["mail", "메일로 보내기"],
              ] as const
            ).map(([k, t]) => (
              <button key={k} type="button" onClick={() => setVia(k)} className={`rounded-full py-2 ${via === k ? "bg-[#e46b8a] font-bold text-white" : "text-ivory-dim"}`}>
                {t}
              </button>
            ))}
          </div>}
          {via === "mail" && <MailInbox device={dev} setDevice={setOpen} onFiles={(f) => onFiles(f)} />}
          {via === "file" && (
            <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.04] px-5 pb-5 pt-5">
              <p className="text-[0.98rem] font-bold text-ivory">카톡 파일 올리기</p>
              <p className="mt-1 text-[0.8rem] leading-[1.6] text-ivory-dim">숫자 분석은 이 휴대폰 안에서만 해요. 결제 전에는 대화가 서버로 가지 않아요.</p>
              <label className="mt-4 flex min-h-[132px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/20 bg-black/20 text-ivory-dim">
                <span className="text-[1.8rem] leading-none">{reading ? "…" : "＋"}</span>
                <span className="text-[0.9rem]">{reading ? "대화 읽는 중…" : "눌러서 올리기"}</span>
                <span className="text-[0.72rem]">.txt · .zip · 인스타 DM</span>
                <input type="file" multiple accept=".txt,.csv,.json,.zip,text/plain,application/json,application/zip,application/x-zip-compressed" className="hidden" disabled={reading} onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
              </label>
              <label className={`mt-3 flex min-h-14 w-full cursor-pointer items-center justify-center rounded-full bg-[#e46b8a] text-[1.02rem] font-bold text-white active:opacity-85 ${reading ? "opacity-60" : ""}`}>
                {reading ? "대화 읽는 중…" : "파일 업로드"}
                <input type="file" multiple accept=".txt,.csv,.json,.zip,text/plain,application/json,application/zip,application/x-zip-compressed" className="hidden" disabled={reading} onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
              </label>
            </div>
          )}
          {err && <p className="mt-3 text-[0.86rem] text-thread">{err}</p>}
          {rooms && (
            <div className="mt-5">
              <p className="text-[0.9rem] font-semibold text-ivory">어떤 대화를 분석할까요?</p>
              <p className="mt-1 text-[0.78rem] text-ivory-dim">대화가 많은 순서예요.</p>
              <div className="mt-3 flex flex-col gap-2">
                {rooms.map((r, i) => (
                  <button key={i} type="button" disabled={reading} onClick={() => openRoom(r)} className="flex items-center justify-between rounded-xl border border-gold-dim bg-ink-soft px-4 py-3.5 text-left text-[0.92rem] text-ivory disabled:opacity-50">
                    <span className="truncate">
                      <span className="mr-2 text-[0.72rem] text-gold">{r.kind === "ig" ? "인스타" : "카톡"}</span>
                      {r.title}
                    </span>
                    <span className="shrink-0 text-[0.76rem] text-ivory-dim">{r.size > 1048576 ? `${(r.size / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(r.size / 1024))}KB`}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {via === "file" && (
            <div className="mt-5">
              <button type="button" onClick={() => setHow(true)} className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-4 text-left">
                <span>
                  <span className="block text-[0.95rem] font-semibold text-ivory">내보내는 방법 보기</span>
                  <span className="mt-0.5 block text-[0.78rem] text-ivory-dim">{dev.replace(" 카톡", "")} 카톡 · {(STEPS[dev] ?? []).length}단계</span>
                </span>
                <span className="text-[1.1rem] text-[#e46b8a]">▶</span>
              </button>
              <ol className="mt-4 flex flex-col gap-2 px-1">
                {(GUIDE.find(([k]) => k === dev)?.[1] ?? GUIDE[0][1]).map((st, i) => (
                  <li key={st} className="flex items-start gap-2.5 text-[0.86rem] leading-[1.6] text-ivory">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[0.72rem] font-bold text-ivory">{i + 1}</span>
                    {st}
                  </li>
                ))}
              </ol>
              <p className="mt-5 text-center text-[0.78rem] text-ivory-dim">다른 기기를 이용 중이신가요?</p>
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {GUIDE.map(([k]) => (
                  <button key={k} type="button" onClick={() => setOpen(k)} className={`rounded-full px-3 py-1.5 text-[0.78rem] ${dev === k ? "bg-ivory font-semibold text-ink" : "border border-white/15 text-ivory-dim"}`}>
                    {k.replace(" 카톡", "")}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button type="button" onClick={onQuiz} className="mt-6 block w-full text-center text-[0.84rem] text-ivory-dim underline underline-offset-4">
            파일 내보내기가 어렵다면 — 캡처로 분석하기
          </button>
        </>
      ) : (
        <>
          <p className="mt-2 text-[0.9rem] text-ivory-dim">
            대화 {msgs.length.toLocaleString()}개를 읽었어요. 내 이름을 골라 주세요. (이름은 서버에 저장하지 않아요)
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            {people.map((p) => (
              <button key={p.name} type="button" onClick={() => pickMe(p.name)} className="flex justify-between rounded-xl border border-gold-dim bg-ink-soft px-4 py-4 text-left text-[0.95rem] text-ivory">
                <span>{p.name}</span>
                <span className="text-[0.8rem] text-ivory-dim">{p.count.toLocaleString()}개</span>
              </button>
            ))}
          </div>
          {err && <p className="mt-3 text-[0.86rem] text-thread">{err}</p>}
          <button type="button" onClick={() => setMsgs(null)} className="mt-5 text-[0.84rem] text-ivory-dim underline underline-offset-4">
            다른 파일 고르기
          </button>
        </>
      )}
    </div>
  );
}

export function StatsPreview({ s, partnerLabel = "그 사람" }: { s: ChatStats; partnerLabel?: string }) {
  const card = "fx-glass rounded-2xl px-5 py-4";
  const num = (v: string | number, cls: string) => {
    const m = typeof v === "number" ? [String(v), String(v), ""] : String(v).match(/^(\d+)(회)?$/);
    return m ? <CountUp value={Number(m[1])} suffix={m[2] ?? ""} className={cls} /> : <span className={cls}>{v}</span>;
  };
  const vs = (k: string, me: string | number, p: string | number, note?: string) => (
    <InView className={`reveal ${card}`}>
      <p className="text-[0.78rem] text-ivory-dim">{k}</p>
      <p className="mt-1 flex items-baseline gap-3 text-ivory">
        <span className="text-[0.82rem]">나 {num(me, "font-display text-[1.5rem] font-bold text-[#e8b04a]")}</span>
        <span className="text-[0.82rem]">{partnerLabel} {num(p, "font-display text-[1.5rem] font-bold text-[#e46b8a]")}</span>
      </p>
      {note && <p className="mt-1 text-[0.78rem] leading-[1.6] text-ivory-dim">{note}</p>}
    </InView>
  );
  const firstShare = Math.round((s.starts.me / Math.max(1, s.starts.me + s.starts.partner)) * 100);
  const d = (t: number) => {
    const x = new Date(t + 9 * 3600 * 1000);
    return `${x.getUTCFullYear()}.${x.getUTCMonth() + 1}.${x.getUTCDate()}`;
  };
  return (
    <div>
      <p className="fx-kicker text-gold">무료 숫자 분석 · 내 휴대폰에서 계산</p>
      <h2 className="font-display mt-3 text-[1.7rem] font-bold leading-snug text-ivory">
        <CountUp value={s.total} className="fx-rose" />개의 대화,
        <br />
        <CountUp value={s.days} className="fx-rose" />일을 읽었어요
      </h2>
      <p className="mt-1 text-[0.82rem] text-ivory-dim">
        {d(s.from)} ~ {d(s.to)}
      </p>
      <SeoaBubble className="mt-3">여기까지는 무료로 계산한 숫자예요. 숫자만으로는 마음을 단정할 수 없어서, 그 뒤는 리포트에서 대화 문장과 같이 읽어요.</SeoaBubble>
      {/* 11/28 경쟁사 비교 후 추가: 한눈에 보이는 '대화 지분' */}
      {(() => {
        const me = Math.round((s.msgs.me / Math.max(1, s.msgs.me + s.msgs.partner)) * 100);
        return (
          <InView className={`reveal ${card} mt-5 text-ivory`}>
            <p className="text-[0.84rem] font-semibold">이 대화, 누가 더 채웠을까</p>
            <p className="mt-2 flex items-end gap-2">
              <span className="font-display rounded-md bg-[#fee500] px-2.5 py-0.5 text-[2.6rem] font-black leading-none text-[#1a1215]">
                <CountUp value={me} />
                <span className="text-[1.2rem]">%</span>
              </span>
              <span className="pb-1 text-[0.8rem] text-ivory-dim">가 내 메시지예요</span>
            </p>
            {[
              ["나", me, "bg-[#fee500]"],
              [partnerLabel, 100 - me, "bg-[#e46b8a]"],
            ].map(([k, v, c]) => (
              <div key={k as string} className="mt-2.5 flex items-center gap-3 text-[0.8rem]">
                <span className="w-14 shrink-0 truncate text-ivory-dim">{k}</span>
                <div className="h-2.5 flex-1 rounded-full bg-white/10">
                  <div className={`fx-bar h-full rounded-full ${c}`} style={{ width: `${v}%` }} />
                </div>
                <span className="w-9 text-right tabular-nums">{v}%</span>
              </div>
            ))}
            <p className="mt-2.5 text-[0.78rem] leading-[1.6] text-ivory-dim">
              나 {s.msgs.me.toLocaleString()}개 · {partnerLabel} {s.msgs.partner.toLocaleString()}개. 비율은 마음의 크기가 아니라 말을 보내는 습관을 보여줘요.
            </p>
          </InView>
        );
      })()}

      <InView className={`reveal ${card} mt-3 text-ivory`}>
        <p className="mb-2 text-[0.84rem] font-semibold">주별 대화 온도</p>
        <TempChart weeks={s.weeks} partnerLabel={partnerLabel} />
        <p className="mt-2 text-[0.8rem] leading-[1.6] text-ivory-dim">
          {s.turnWeek ? `${s.turnWeek}에 ${partnerLabel} 쪽 온도가 가장 크게 내려갔어요.` : "주별로 큰 꺾임은 보이지 않아요."} 온도는 메시지 비중·먼저 연락·답장 속도·질문과 감정 표현으로 계산한 상대적인 지표예요. 0은 대화가 없던 주예요.
        </p>
      </InView>
      <div className="mt-3 grid grid-cols-1 gap-3">
        {vs("먼저 말 건 횟수 (6시간 넘게 쉬었다가)", s.starts.me, s.starts.partner, s.starts.me + s.starts.partner > 0 ? `대화를 여는 쪽의 ${firstShare}%가 나예요.` : "6시간 넘게 쉬었다가 다시 시작한 대화는 아직 없어요.")}
        {vs("답장 시간 (중앙값)", fmtMin(s.replyMin.me), fmtMin(s.replyMin.partner), s.partnerReplyEarly !== null && s.partnerReplyLate !== null ? `${partnerLabel} 답장: 앞 기간 ${fmtMin(s.partnerReplyEarly)} → 최근 ${fmtMin(s.partnerReplyLate)}` : undefined)}
        {vs("만나자는 말", `${s.meetAsk.me}회`, `${s.meetAsk.partner}회`)}
        {vs("'다음에·언젠가'", `${s.vague.me}회`, `${s.vague.partner}회`)}
        {vs("좋아·보고 싶어 같은 감정 표현", `${s.feelingWords.me}회`, `${s.feelingWords.partner}회`)}
        {vs("대화를 마지막으로 남긴 쪽", `${s.ends.me}회`, `${s.ends.partner}회`)}
        {s.longestWait && s.longestWait.hours >= 1 && (
          <InView className={`reveal ${card}`}>
            <p className="text-[0.78rem] text-ivory-dim">내가 보낸 뒤 가장 오래 기다린 답장</p>
            <p className="font-display mt-1 text-[1.5rem] font-bold text-[#e46b8a]">{fmtMin(Math.round(s.longestWait.hours * 60))}</p>
            <p className="mt-1 text-[0.78rem] leading-[1.6] text-ivory-dim">{d(s.longestWait.at)}에 보낸 메시지 · 그 시기에 무슨 일이 있었는지는 리포트에서 대화로 짚어 드려요.</p>
          </InView>
        )}
        {s.partnerLenDayNight && s.partnerLenDayNight.nightMsgs >= 5 && (
          <InView className={`reveal ${card}`}>
            <p className="text-[0.78rem] text-ivory-dim">{partnerLabel}의 메시지 길이 · 낮 vs 밤(22시~6시)</p>
            <p className="mt-1 flex items-baseline gap-3 text-ivory">
              <span className="text-[0.82rem]">낮 {num(s.partnerLenDayNight.day, "font-display text-[1.5rem] font-bold text-[#e8b04a]")}자</span>
              <span className="text-[0.82rem]">밤 {num(s.partnerLenDayNight.night, "font-display text-[1.5rem] font-bold text-[#e46b8a]")}자</span>
            </p>
            <p className="mt-1 text-[0.78rem] leading-[1.6] text-ivory-dim">
              {s.partnerLenDayNight.night > s.partnerLenDayNight.day * 1.3 ? "밤에 말이 더 길어지는 편이에요." : s.partnerLenDayNight.day > s.partnerLenDayNight.night * 1.3 ? "낮에 말이 더 긴 편이에요." : "시간대에 따라 길이 차이는 크지 않아요."}
            </p>
          </InView>
        )}
      </div>
      {s.lastFrom === "me" && (
        <p className="mt-3 rounded-2xl bg-[#e46b8a]/10 px-5 py-3 text-[0.86rem] leading-[1.7] text-ivory">
          파일의 마지막 메시지는 내가 보냈고, 그 뒤로 {partnerLabel}의 답이 없어요.
        </p>
      )}
    </div>
  );
}
