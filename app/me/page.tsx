import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import SubShell from "@/components/home4/SubShell";
import { currentMemberId } from "@/lib/member-auth";
import { getMember } from "@/lib/member-store";
import { memberBox } from "@/lib/member-box";
import BoxList from "@/components/member/BoxList";
import LocalOrderCard from "@/components/member/LocalOrderCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "MY | 월하연 月下緣", robots: { index: false } };

/** 11/30 운영자 요청: MY — 로그인 전이면 로그인 화면으로, 로그인하면 쿠폰·보관함 */
export default async function MePage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;
  const id = await currentMemberId();
  const me = id ? await getMember(id) : null;
  if (!me) redirect(`/login?next=/me${err ? `&err=${encodeURIComponent(err)}` : ""}`);
  const items = await memberBox(me);
  const kakao = me.provider !== "email";

  return (
    <SubShell title="MY" active="box">
      <div className="px-4 pt-3">
        {/* 프로필 */}
        <section className="flex items-center gap-3.5 rounded-2xl border border-[#2A2A2E] bg-[#18181B] p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/wolhwa/v4/avatar.webp" alt="" aria-hidden className="h-14 w-14 rounded-full object-cover" />
          <div className="min-w-0 flex-1">
            <p className="m-0 truncate text-[18px] font-black text-white">{me.nickname || "회원"}님</p>
            <p className="m-0 mt-0.5 flex items-center gap-1.5 text-[12px] text-[#B5B5BA]">
              <span className={`rounded px-1.5 py-[1px] text-[10.5px] font-bold ${kakao ? "bg-[#FEE500] text-black/80" : "bg-[#2A2A2E] text-[#D9D9DE]"}`}>{kakao ? "카카오" : "이메일"}</span>
              로그인 중
            </p>
          </div>
        </section>

        {/* 쿠폰함 */}
        <section className="mt-6">
          <h2 className="m-0 text-[17px] font-extrabold">쿠폰함</h2>
          {kakao ? (
            <div className="relative mt-2.5 flex overflow-hidden rounded-2xl bg-[#FEE500] text-black/85">
              <div className="flex-1 px-5 py-4">
                <p className="m-0 text-[12px] font-bold">카카오 가입 쿠폰</p>
                <p className="m-0 mt-1 text-[24px] font-black">{me.coupon_paid_order ? "사용 완료" : "3,000원"}</p>
                <p className="m-0 mt-1 text-[12px] leading-[1.6]">
                  {me.coupon_paid_order ? "첫 결제에 쿠폰을 사용했어요." : "재회 분석 첫 구매가(무료 미리보기 후 72시간)에 자동으로 적용돼 9,900원이 돼요."}
                </p>
              </div>
              <span aria-hidden className="w-px border-l-2 border-dashed border-black/20" />
              <div className="flex w-[84px] items-center justify-center text-center text-[12px] font-extrabold">{me.coupon_paid_order ? "사용함" : "자동 적용"}</div>
            </div>
          ) : (
            <a href="/api/auth/kakao?next=/me" className="mt-2.5 block rounded-2xl border border-dashed border-[#5a4a20] bg-[#18181B] px-5 py-4">
              <p className="m-0 text-[14px] font-bold text-white">가입 쿠폰은 카카오 가입 회원에게 드려요</p>
              <p className="m-0 mt-1 text-[12.5px] text-[#FEE500]">카카오로 1초 가입하고 쿠폰 받기 ›</p>
            </a>
          )}
        </section>

        {/* 보관함 */}
        <section className="mt-7">
          <div className="flex items-end justify-between">
            <h2 className="m-0 text-[17px] font-extrabold">보관함</h2>
            <Link href="/box" className="text-[12.5px] text-[#B5B5BA]">
              전체 보기 ›
            </Link>
          </div>
          <div className="mt-2.5 flex flex-col gap-2.5">
            <LocalOrderCard
              skip={items.map((x) => x.order)}
              empty={
                items.length === 0 ? (
                  <Link href="/apply" className="block rounded-2xl border border-dashed border-[#3a3a40] px-5 py-6 text-center">
                    <span className="block text-[14px] font-bold text-white">아직 담긴 게 없어요</span>
                    <span className="mt-1 block text-[12.5px] text-[#E4627B]">재회 분석 무료 미리보기 받기 ›</span>
                  </Link>
                ) : null
              }
            />
            {items.length > 0 && <BoxList items={items} limit={3} />}
          </div>
        </section>

        {/* 메뉴 */}
        <ul className="m-0 mt-7 list-none divide-y divide-[#2A2A2E] rounded-2xl border border-[#2A2A2E] bg-[#18181B] p-0">
          {(
            [
              ["카톡 대화 분석하기", "/chat"],
              ["카톡 분석 결과 다시 받기", "/chat/my"],
              ["후기 보기", "/reviews"],
              ["환불정책", "/refund"],
            ] as const
          ).map(([t, h]) => (
            <li key={h}>
              <Link href={h} className="flex items-center justify-between px-4 py-[15px] text-[14.5px] text-[#F5F5F5]">
                {t}
                <span aria-hidden className="text-[#77777e]">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <form action="/api/auth/logout" method="post" className="mt-6 text-center">
          <button type="submit" className="text-[12.5px] text-[#8f8f96] underline underline-offset-4">
            로그아웃
          </button>
        </form>
      </div>
    </SubShell>
  );
}
