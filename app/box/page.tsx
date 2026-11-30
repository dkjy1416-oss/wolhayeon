import type { Metadata } from "next";
import Link from "next/link";
import SubShell from "@/components/home4/SubShell";
import { currentMemberId } from "@/lib/member-auth";
import { getMember } from "@/lib/member-store";
import { memberBox, type BoxItem } from "@/lib/member-box";
import BoxList from "@/components/member/BoxList";
import LocalOrderCard from "@/components/member/LocalOrderCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "보관함 | 월하연 月下緣", robots: { index: false } };

/** 11/30 운영자 요청: 하단 '보관함' — 내 미리보기·결과 */
export default async function BoxPage() {
  const id = await currentMemberId();
  const me = id ? await getMember(id) : null;
  const items: BoxItem[] = me ? await memberBox(me) : [];

  return (
    <SubShell title="보관함" active="box">
      <div className="px-4 pt-3">
        {!me && (
          <Link href="/login?next=/box" className="relative block overflow-hidden rounded-2xl bg-[#7A1E31] p-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/wolhwa/v4/thread.webp" alt="" aria-hidden className="absolute inset-y-0 right-0 h-full w-[44%] object-cover object-[50%_25%] [mask-image:linear-gradient(to_right,transparent,black_45%)]" />
            <span className="relative block text-[11.5px] font-bold text-[#F3B6C2]">로그인하면</span>
            <span className="relative mt-1 block text-[19px] font-black leading-[1.35] text-white">
              미리보기·결과를
              <br />
              어느 기기에서든
            </span>
            <span className="relative mt-3 inline-block rounded-full bg-[#FEE500] px-4 py-2 text-[12.5px] font-bold text-[#191919]">카카오 1초 가입 · 로그인 ›</span>
          </Link>
        )}

        {me && (
          <p className="m-0 text-[13px] text-[#B5B5BA]">
            <b className="text-white">{me.nickname || "회원"}</b>님의 보관함 · {items.length}개
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2.5">
          <LocalOrderCard
            skip={items.map((x) => x.order)}
            empty={
              items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#3a3a40] px-5 py-8 text-center">
                  <p className="m-0 text-[15px] font-bold text-white">아직 담긴 게 없어요</p>
                  <p className="m-0 mt-1.5 text-[13px] leading-[1.7] text-[#B5B5BA] [word-break:keep-all]">무료 미리보기를 받거나 결제하면 이곳에 자동으로 모여요.</p>
                </div>
              ) : null
            }
          />
          {items.length > 0 && <BoxList items={items} />}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <Link href="/apply" className="rounded-2xl bg-[#8E2338] px-4 py-4 text-[14px] font-extrabold text-white">
            재회 분석
            <span className="mt-0.5 block text-[12px] font-medium text-white/80">무료 미리보기 ›</span>
          </Link>
          <Link href="/chat" className="rounded-2xl border border-[#2A2A2E] bg-[#18181B] px-4 py-4 text-[14px] font-extrabold text-white">
            카톡 분석
            <span className="mt-0.5 block text-[12px] font-medium text-[#B5B5BA]">숫자 분석 무료 ›</span>
          </Link>
        </div>
        <p className="m-0 mt-5 text-center text-[12px] text-[#8f8f96]">
          결제한 이메일로 결과를 다시 받고 싶다면{" "}
          <Link href="/chat/my" className="text-[#E4627B] underline underline-offset-2">
            카톡 결과 다시 받기
          </Link>
        </p>
      </div>
    </SubShell>
  );
}
