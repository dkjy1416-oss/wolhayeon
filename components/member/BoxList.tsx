/** 11/30 보관함 목록 (서버에서 받은 항목을 그리기만) */
import Link from "next/link";
import type { BoxItem } from "@/lib/member-box";

const TONE: Record<BoxItem["tone"], string> = {
  ready: "bg-[#E4627B] text-white",
  wait: "bg-[#2A2A2E] text-[#D9D9DE]",
  preview: "bg-[#2A0D15] text-[#F3B6C2]",
};

export default function BoxList({ items, limit }: { items: BoxItem[]; limit?: number }) {
  const list = limit ? items.slice(0, limit) : items;
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {list.map((it) => {
        const inner = (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={it.img} alt="" aria-hidden className="h-[72px] w-[72px] shrink-0 rounded-xl object-cover object-[50%_20%]" />
            <span className="min-w-0 flex-1">
              <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${TONE[it.tone]}`}>{it.badge}</span>
              <span className="mt-1 block truncate text-[15px] font-bold text-white">{it.title}</span>
              <span className="mt-0.5 block text-[12px] text-[#8f8f96]">
                {it.date} · {it.order}
              </span>
              <span className={`mt-0.5 block text-[12.5px] ${it.href ? "font-semibold text-[#E4627B]" : "text-[#B5B5BA]"}`}>
                {it.cta}
                {it.href ? " ›" : ""}
              </span>
            </span>
          </>
        );
        return (
          <li key={`${it.kind}-${it.order}`}>
            {it.href ? (
              <Link href={it.href} className="flex items-center gap-3.5 rounded-2xl border border-[#2A2A2E] bg-[#18181B] p-3 active:bg-[#1f1f23]">
                {inner}
              </Link>
            ) : (
              <div className="flex items-center gap-3.5 rounded-2xl border border-[#2A2A2E] bg-[#18181B] p-3">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
