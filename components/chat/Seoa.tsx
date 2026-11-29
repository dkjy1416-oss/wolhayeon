/**
 * 11/29 운영자 요청: 카톡 분석(/chat) 안에서 서아 캐릭터를 많이 쓰기.
 * 서아는 카톡 분석 전용 — 재회 분석·책은 월화 그대로.
 * 말투 원칙: 상대 마음은 '가능성'으로만, 단정·보장 없음.
 */
import type { ReactNode } from "react";

export const seoaImg = (name: string) => `/wolhwa/seoa/set/${name}.webp`;

/** 작은 얼굴 + 분홍 말풍선 (서아가 한 줄 말해 주는 느낌) */
export function SeoaBubble({ children, className = "", big = false }: { children: ReactNode; className?: string; big?: boolean }) {
  return (
    <div className={`flex items-start gap-2 text-left ${className}`}>
      <img src="/wolhwa/seoa/avatar.webp" alt="서아" className={`${big ? "h-10 w-10" : "h-7 w-7"} shrink-0 rounded-full border border-[#e46b8a]/50 object-cover`} />
      <p className={`rounded-2xl rounded-tl-md border border-[#e46b8a]/30 bg-[#2a1820] px-3 py-2 leading-[1.65] text-[#f3d6de] ${big ? "text-[0.92rem]" : "text-[0.78rem]"}`}>
        <b className="mr-1 text-[#ff8fab]">서아</b>
        {children}
      </p>
    </div>
  );
}

/** 서아 그림 + 말풍선 (구간 시작에 한 번씩) */
export function SeoaCard({ img, children, className = "", flip = false }: { img: string; children: ReactNode; className?: string; flip?: boolean }) {
  return (
    <div className={`flex items-end gap-3 ${flip ? "flex-row-reverse" : ""} ${className}`}>
      <img src={seoaImg(img)} alt="" loading="lazy" className="aspect-[3/4] w-[34%] max-w-[150px] shrink-0 rounded-2xl border border-white/10 object-cover object-top shadow-[0_12px_30px_rgba(0,0,0,0.45)]" />
      <p
        className={`relative mb-3 flex-1 rounded-2xl border border-[#e46b8a]/30 bg-[#2a1820] px-4 py-3 text-left text-[0.88rem] leading-[1.7] text-[#f3d6de] ${flip ? "rounded-br-md" : "rounded-bl-md"}`}
      >
        <b className="mb-0.5 block text-[0.76rem] text-[#ff8fab]">서아</b>
        {children}
      </p>
    </div>
  );
}

/** 11/29 2차: 사진 카드처럼 잘린 그림 대신 배경 없는 서아 + 말풍선 (아래는 부드럽게 사라짐, 살짝 떠 있음) */
export function SeoaCut({ img, children, className = "", flip = false, width = "w-[42%]" }: { img: "cut_phone" | "cut_chin" | "cut_offer"; children: ReactNode; className?: string; flip?: boolean; width?: string }) {
  return (
    <div className={`relative flex items-center gap-2 ${flip ? "flex-row-reverse" : ""} ${className}`}>
      <div className={`relative shrink-0 ${width} max-w-[200px]`}>
        <div className="seoa-glow absolute inset-x-[10%] top-[18%] h-[60%] rounded-full bg-[#e46b8a]/25 blur-3xl" aria-hidden />
        <img src={seoaImg(img)} alt="" loading="lazy" className="seoa-float seoa-fade-b relative block h-auto w-full" />
      </div>
      <p
        className={`relative flex-1 rounded-2xl border border-[#e46b8a]/30 bg-[#2a1820] px-4 py-3 text-left text-[0.88rem] leading-[1.7] text-[#f3d6de] ${flip ? "rounded-br-md" : "rounded-bl-md"}`}
      >
        <b className="mb-0.5 block text-[0.76rem] text-[#ff8fab]">서아</b>
        {children}
      </p>
    </div>
  );
}

/** 귀여운 서아 (둥근 그림, 가장자리는 배경으로 스며듦) */
export function SeoaChibi({ className = "" }: { className?: string }) {
  return <img src={seoaImg("chibi")} alt="" loading="lazy" className={`seoa-round seoa-float block h-auto ${className}`} />;
}
