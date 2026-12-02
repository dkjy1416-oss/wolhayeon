/** 12/02 검색 노출: robots.txt — 관리자·결제·개인 결과 화면은 수집 제외 */
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/", "/apply/preview", "/apply/complete", "/result/", "/chat/result/", "/chat/order/", "/payment/", "/me", "/box", "/login", "/PrivSafer/success.html", "/PrivSafer/fail.html"],
      },
    ],
    sitemap: "https://thewolha.com/sitemap.xml",
    host: "https://thewolha.com",
  };
}
