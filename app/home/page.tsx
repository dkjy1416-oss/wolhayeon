import type { Metadata } from "next";
import { getPublicReviews } from "@/lib/reviews";
import { getSiteTotals } from "@/lib/site-totals";
import HomeV4 from "@/components/home4/HomeV4";
import Totals from "@/components/home3/Totals";

/* 11/26 새 홈 (/home). 12/02 운영자 요청 "검색 노출 전체 세팅"으로 색인 허용 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "월하연 月下緣 | 재회 분석 · 카톡 분석 · 재회의 책",
  description: "헤어진 뒤 연락할지 말지, 그 사람 카톡의 온도, 지금 보낼 한 문장. 월화가 사연과 대화를 읽고 정리해 드려요. 미리보기 무료.",
  alternates: { canonical: "https://thewolha.com/home" },
};

export default async function HomePage() {
  const [reviews, totals] = await Promise.all([getPublicReviews(10), getSiteTotals().catch(() => null)]);
  /* 후기·평점은 실제 공개 후기만. 없으면 칸을 숨김 */
  const rating = reviews.length ? Math.round((reviews.reduce((a, r) => a + r.rating, 0) / reviews.length) * 10) / 10 : null;
  return (
    <HomeV4
      reviews={reviews.map((r) => ({ id: r.id, rating: r.rating, body: r.body, name: r.name, product: r.product, incentive: r.incentive }))}
      rating={rating}
      totalsNode={totals ? <Totals totals={totals} /> : null}
    />
  );
}
