import type { Metadata } from "next";
import Header from "@/components/Header";
import ChatFunnel from "@/components/chat/ChatFunnel";
import { getSiteTotals } from "@/lib/site-totals";
import { getPublicReviews } from "@/lib/reviews";

/* 11/27: 후기 · 누적 집계를 요청마다 새로 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "카톡 대화 분석 | 월하연 月下緣",
  description: "그 사람 카톡, 캡처만 올리세요. 대화 온도·답장이 식은 지점·지금 보내면 안 되는 말·다음 메시지까지. 질문 10개 무료 유형 진단.",
  openGraph: {
    title: "그 사람 카톡, 숫자로 읽어 드려요 | 월하연",
    description: "답장 시간·먼저 연락·대화 온도 — 대화 파일만 올리면 1분 무료 분석",
    images: [{ url: "/og/chat.jpg", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", title: "그 사람 카톡, 숫자로 읽어 드려요 | 월하연", description: "답장 시간·먼저 연락·대화 온도 — 대화 파일만 올리면 1분 무료 분석", images: ["/og/chat.jpg"] },
};

export default async function ChatPage() {
  const [totals, reviews] = await Promise.all([getSiteTotals().catch(() => null), getPublicReviews(8).catch(() => [])]);
  return (
    <>
      {/* 11/30 운영자 요청: 오른쪽 위 '무료 유형 보기' 버튼 없앰 */}
      <Header hideCta />
      <main className="fx-grain bg-[#0e0b0d] min-h-[100svh]">
        <ChatFunnel totals={totals} reviews={reviews} />
      </main>
    </>
  );
}
