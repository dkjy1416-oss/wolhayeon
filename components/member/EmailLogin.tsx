"use client";

/** 11/30 이메일 가입·로그인 — 비밀번호 없이 메일로 받은 링크를 누르면 끝 */
import { useState } from "react";

export default function EmailLogin({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "sending") return;
    setState("sending");
    try {
      const r = await fetch("/api/auth/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, next }) });
      const j = (await r.json()) as { ok?: boolean; message?: string };
      setMsg(j.message ?? "");
      setState(j.ok ? "sent" : "error");
    } catch {
      setMsg("연결이 불안정해요. 잠시 후 다시 시도해 주세요.");
      setState("error");
    }
  };

  if (state === "sent")
    return (
      <div className="rounded-2xl border border-[#3a2a2f] bg-[#18181B] px-5 py-5 text-center">
        <p className="m-0 text-[28px]" aria-hidden>
          ✉️
        </p>
        <p className="m-0 mt-2 text-[16px] font-extrabold text-white">메일함을 확인해 주세요</p>
        <p className="m-0 mt-1.5 text-[13px] leading-[1.7] text-[#B5B5BA] [word-break:keep-all]">{msg}</p>
        <button type="button" onClick={() => setState("idle")} className="mt-3 text-[12.5px] text-[#E4627B] underline underline-offset-4">
          다른 이메일로 받기
        </button>
      </div>
    );

  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5">
      <label htmlFor="login-email" className="sr-only">
        이메일
      </label>
      <input
        id="login-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="이메일 주소"
        className="h-[54px] rounded-[14px] border border-[#2A2A2E] bg-[#18181B] px-4 text-[16px] text-white outline-none placeholder:text-[#77777e] focus:border-[#8E2338]"
      />
      <button
        type="submit"
        disabled={state === "sending"}
        className="h-[54px] rounded-[14px] border border-[#8E2338] bg-[#2A0D15] text-[15px] font-extrabold text-white transition-opacity disabled:opacity-60"
      >
        {state === "sending" ? "보내는 중…" : "이메일로 가입 · 로그인"}
      </button>
      {state === "error" && <p className="m-0 text-center text-[12.5px] text-[#F3B6C2]">{msg}</p>}
      <p className="m-0 text-center text-[11.5px] leading-[1.6] text-[#8f8f96]">비밀번호 없이, 메일로 받은 링크를 누르면 가입과 로그인이 함께 끝나요.</p>
    </form>
  );
}
