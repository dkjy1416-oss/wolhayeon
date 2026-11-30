import type { Metadata } from "next";
import Link from "next/link";
import { currentMemberId } from "@/lib/member-auth";
import { getMember } from "@/lib/member-store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "내 보관함 | 월하연 月下緣", robots: { index: false } };

const ERR: Record<string, string> = {
  setup: "카카오 로그인을 준비하고 있어요. 잠시 후 다시 시도해 주세요.",
  cancel: "카카오 로그인을 취소했어요.",
};

export default async function MePage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;
  const id = await currentMemberId();
  const me = id ? await getMember(id) : null;

  return (
    <main className="mx-auto flex min-h-[100svh] max-w-[480px] flex-col px-6 pb-16 pt-24">
      <p className="text-xs tracking-[0.35em] text-gold/90">月下緣</p>
      {me ? (
        <>
          <h1 className="font-display mt-4 text-[1.6rem] font-bold leading-snug text-ivory">{me.nickname || "회원"}님의 보관함</h1>
          <p className="mt-2 text-[0.92rem] leading-[1.75] text-ivory-dim">결제한 결과는 지금처럼 메일로도 보내 드려요. 결과를 이곳에서 모아 보는 기능을 준비하고 있어요.</p>
          {/* 11/30 가입 쿠폰 */}
          <div className="mt-6 rounded-2xl bg-[#fee500] px-5 py-4 text-black/85">
            <p className="text-[0.8rem] font-semibold">카카오 가입 쿠폰</p>
            <p className="mt-1 text-[1.25rem] font-black">{me.coupon_paid_order ? "사용 완료" : "3,000원"}</p>
            <p className="mt-1 text-[0.8rem] leading-[1.6]">
              {me.coupon_paid_order ? "첫 결제에 쿠폰을 사용했어요." : "재회 분석 첫 구매가(무료 미리보기 후 72시간)에 자동으로 적용돼 9,900원이 돼요."}
            </p>
          </div>
          <div className="mt-8 flex flex-col gap-3">
            <Link href="/chat" className="flex min-h-14 items-center justify-center rounded-full bg-[#e46b8a] text-[1rem] font-bold text-white">카톡 대화 분석하기</Link>
            <Link href="/apply" className="flex min-h-14 items-center justify-center rounded-full border border-white/20 text-[1rem] text-ivory">재회 분석 무료 미리보기</Link>
          </div>
          <form action="/api/auth/logout" method="post" className="mt-10 text-center">
            <button type="submit" className="text-[0.84rem] text-ivory-dim underline underline-offset-4">로그아웃</button>
          </form>
        </>
      ) : (
        <>
          <h1 className="font-display mt-4 text-[1.6rem] font-bold leading-snug text-ivory">카카오로 가입하고<br />3,000원 쿠폰 받기</h1>
          <p className="mt-2 text-[0.92rem] leading-[1.75] text-ivory-dim">가입 쿠폰은 재회 분석 첫 결제에 자동으로 적용돼요(첫 구매가 12,900원 → 9,900원). 가입하지 않아도 무료 미리보기와 결제는 그대로 이용할 수 있어요.</p>
          {err && <p className="mt-5 rounded-2xl bg-white/[0.06] px-4 py-3 text-[0.86rem] text-ivory">{ERR[err] ?? "로그인 중 문제가 생겼어요. 다시 시도해 주세요."}</p>}
          {/* 카카오 디자인 가이드: #FEE500 바탕, 검정 85% 글자, 말풍선 심볼 */}
          <a href="/api/auth/kakao?next=/me" className="mt-8 flex min-h-14 items-center justify-center gap-2 rounded-xl bg-[#FEE500] text-[1rem] font-semibold text-black/85">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#000" d="M12 3C6.48 3 2 6.58 2 11c0 2.85 1.86 5.35 4.67 6.77l-.95 3.47c-.08.3.26.54.52.37l4.13-2.74c.53.07 1.07.13 1.63.13 5.52 0 10-3.58 10-8S17.52 3 12 3z"/></svg>
            카카오 로그인
          </a>
          <p className="mt-4 text-center text-[0.74rem] leading-[1.7] text-ivory-dim">
            로그인 시 <Link href="/guide" className="underline">이용안내</Link>과 <Link href="/privacy" className="underline">개인정보처리방침</Link>에 동의하게 돼요.
          </p>
        </>
      )}
    </main>
  );
}
