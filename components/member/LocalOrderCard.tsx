"use client";

/** 11/30 보관함 — 이 기기에서 본 무료 미리보기 (로그인 없이도 보임) */
import { useEffect, useState } from "react";
import Link from "next/link";
import { readOrder } from "@/components/book/ResumeOrder";

export default function LocalOrderCard({ skip = [], empty = null }: { skip?: string[]; empty?: React.ReactNode }) {
  const [s, setS] = useState<{ o: string; n: string; u: string } | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const x = readOrder();
    if (x && !skip.includes(x.o)) setS(x);
    setReady(true);
  }, [skip]);
  /* 이 기기 미리보기도 없을 때만 '비어 있음' 안내 */
  if (!s) return ready ? <>{empty}</> : null;
  return (
    <Link href={s.u || `/apply/preview?order=${encodeURIComponent(s.o)}`} className="flex items-center gap-3.5 rounded-2xl border border-[#2A2A2E] bg-[#18181B] p-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/wolhwa/v4/smile.webp" alt="" aria-hidden className="h-[72px] w-[72px] shrink-0 rounded-xl object-cover object-[50%_20%]" />
      <span className="min-w-0 flex-1">
        <span className="inline-block rounded-full bg-[#2A0D15] px-2 py-0.5 text-[11px] font-bold text-[#F3B6C2]">이 기기에서 본 미리보기</span>
        <span className="mt-1 block truncate text-[15px] font-bold text-white">{s.n ? `${s.n}님의 ` : ""}재회 분석 미리보기</span>
        <span className="mt-0.5 block text-[12.5px] text-[#E4627B]">이어 보기 ›</span>
      </span>
    </Link>
  );
}
