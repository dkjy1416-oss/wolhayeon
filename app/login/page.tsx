import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentMemberId, safeNext } from "@/lib/member-auth";
import EmailLogin from "@/components/member/EmailLogin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "로그인 · 회원가입 | 월하연 月下緣", robots: { index: false } };

const ERR: Record<string, string> = {
  setup: "카카오 로그인을 준비하고 있어요. 잠시 후 다시 시도해 주세요.",
  cancel: "카카오 로그인을 취소했어요.",
  link: "로그인 링크가 만료됐어요. 메일을 다시 받아 주세요.",
};

const PERKS: Array<[string, string, string]> = [
  ["🎟", "가입 쿠폰", "카카오 가입 시 바로"],
  ["🗂", "보관함", "미리보기·결과 모아 보기"],
  ["🌙", "이어 보기", "다른 기기에서도 그대로"],
];

/** 11/30 운영자 요청: MY → 디자인된 로그인 화면 (카카오 1초 가입 + 이메일 가입) */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; err?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next ?? "/me");
  if (await currentMemberId()) redirect(next);
  const err = sp.err;

  return (
    <div className="min-h-screen bg-[#050505]">
      <main className="relative mx-auto min-h-[100svh] w-full max-w-[480px] overflow-hidden bg-[#0B0B0C] px-5 pb-12 text-[#F5F5F5]">
        {/* 배경: 달빛 + 월화 */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[420px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/wolhwa/v4/thread.webp" alt="" className="h-full w-full object-cover object-[50%_22%] opacity-60" />
          <span className="absolute inset-0 bg-gradient-to-b from-[#0B0B0C]/30 via-[#0B0B0C]/55 to-[#0B0B0C]" />
          <span className="absolute left-1/2 top-[64px] h-[180px] w-[180px] -translate-x-1/2 rounded-full bg-[#E4627B]/20 blur-[60px]" />
        </div>

        <header className="relative flex h-[56px] items-center justify-between">
          <Link href="/home" aria-label="홈으로" className="-ml-2 flex h-11 w-11 items-center justify-center text-white">
            <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <span className="font-display text-[18px] text-[#E4627B]">
            월하연 <span className="text-[11px] text-[#B5B5BA]">月下緣</span>
          </span>
          <span className="w-11" />
        </header>

        <section className="relative pt-[150px]">
          <p className="m-0 text-[12.5px] font-bold tracking-[0.2em] text-[#F3B6C2]">MEMBERSHIP</p>
          <h1 className="m-0 mt-2 text-[28px] font-black leading-[1.32] tracking-[-0.02em]">
            월화가 읽은 이야기,
            <br />
            보관함에 모아 둘게요
          </h1>
          <p className="m-0 mt-2.5 text-[14px] leading-[1.7] text-[#C9C9CE] [word-break:keep-all]">가입하면 무료 미리보기와 결과를 한곳에서 다시 볼 수 있어요.</p>
        </section>

        <ul className="relative m-0 mt-6 grid list-none grid-cols-3 gap-2 p-0">
          {PERKS.map(([ic, t, d]) => (
            <li key={t} className="rounded-2xl border border-[#2A2A2E] bg-[#141416]/90 px-2 py-3 text-center">
              <span aria-hidden className="block text-[22px] leading-none">
                {ic}
              </span>
              <span className="mt-1.5 block text-[13px] font-extrabold text-white">{t}</span>
              <span className="mt-0.5 block text-[10.5px] leading-[1.4] text-[#9a9aa0] [word-break:keep-all]">{d}</span>
            </li>
          ))}
        </ul>

        {err && <p className="relative m-0 mt-5 rounded-2xl bg-[#2A0D15] px-4 py-3 text-[13px] text-[#F3B6C2]">{ERR[err] ?? "로그인 중 문제가 생겼어요. 다시 시도해 주세요."}</p>}

        {/* 카카오 디자인 가이드: #FEE500 바탕, 검정 85% 글자, 말풍선 심볼 */}
        <div className="relative mt-7">
          <span className="absolute -top-3 right-4 z-10 rounded-full bg-[#E4627B] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-[0_4px_12px_rgba(228,98,123,0.45)]">
            가입 쿠폰 바로 지급
          </span>
          <a
            href={`/api/auth/kakao?next=${encodeURIComponent(next)}`}
            className="flex h-[58px] items-center justify-center gap-2 rounded-[14px] bg-[#FEE500] text-[16px] font-extrabold text-black/85 shadow-[0_10px_28px_rgba(254,229,0,0.18)]"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#000" d="M12 3C6.48 3 2 6.58 2 11c0 2.85 1.86 5.35 4.67 6.77l-.95 3.47c-.08.3.26.54.52.37l4.13-2.74c.53.07 1.07.13 1.63.13 5.52 0 10-3.58 10-8S17.52 3 12 3z" />
            </svg>
            카카오로 1초 만에 시작하기
          </a>
        </div>

        <div className="relative my-6 flex items-center gap-3 text-[12px] text-[#77777e]">
          <span className="h-px flex-1 bg-[#2A2A2E]" />
          또는 이메일로
          <span className="h-px flex-1 bg-[#2A2A2E]" />
        </div>

        <EmailLogin next={next} />

        <p className="relative m-0 mt-8 text-center text-[11.5px] leading-[1.8] text-[#8f8f96] [word-break:keep-all]">
          가입하지 않아도 무료 미리보기와 결제는 그대로 이용할 수 있어요.
          <br />
          시작하면{" "}
          <Link href="/guide" className="underline underline-offset-2">
            이용안내
          </Link>
          와{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            개인정보처리방침
          </Link>
          에 동의하게 돼요.
        </p>
      </main>
    </div>
  );
}
