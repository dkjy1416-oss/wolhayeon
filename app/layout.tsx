import type { Metadata, Viewport } from "next";
import "./globals.css";
import CsChatWidget from "@/components/cs/CsChatWidget";
import { Analytics } from "@vercel/analytics/next";
import SiteTracker from "@/components/SiteTracker";
import MetaPixel from "@/components/MetaPixel";

export const metadata: Metadata = {
  metadataBase: new URL("https://thewolha.com"),
  title: "월하연 月下緣 | 헤어진 뒤, 아직 남아 있는 마음을 읽는 시간",
  description:
    "연락해야 할지, 기다려야 할지, 놓아야 할지 헷갈릴 때. 월화가 관계의 흐름과 지금의 마음을 함께 들여다봅니다.",
  openGraph: {
    title: "오늘 밤도 그 사람 생각이라면 | 월하연 月下緣",
    description:
      "연락해야 할까, 기다려야 할까. 그 마음이 사랑인지 미련인지 — 월화가 무료로 먼저 읽어줘요.",
    url: "https://thewolha.com",
    siteName: "월하연 月下緣",
    images: [{ url: "/og-image.png", width: 1200, height: 630 }],
    locale: "ko_KR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "오늘 밤도 그 사람 생각이라면 | 월하연 月下緣",
    description:
      "연락해야 할까, 기다려야 할까. 그 마음이 사랑인지 미련인지 — 월화가 무료로 먼저 읽어줘요.",
    images: ["/og-image.png"],
  },
  /* 12/02 검색 노출: 사이트 소유 확인 (구글 서치콘솔) */
  verification: { google: "8VUHe603iZBOtFXIFBblS_7y98uRo1Cwit8RlNPJQtc", other: { "naver-site-verification": "9f3f6dd86063f605e68e230e2cb6aeb7a28c1117" } },
};

export const viewport: Viewport = {
  themeColor: "#0a0908",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        {/* 글꼴: 본문 프리텐다드(OFL) · 제목 노토 세리프 KR(10/31, 고운바탕은 대체용) */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Dodum&display=swap" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="antialiased">
        {children}
        <CsChatWidget />
        <Analytics />
        <SiteTracker />
        <MetaPixel />
      </body>
    </html>
  );
}
