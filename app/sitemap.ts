/** 12/02 검색 노출: 사이트맵 (월하연 + PrivSafer) — /sitemap.xml */
import type { MetadataRoute } from "next";
import { COLUMNS } from "@/lib/home/columns";

const SITE = "https://thewolha.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const pages: Array<[string, number, MetadataRoute.Sitemap[number]["changeFrequency"]]> = [
    ["/", 1, "weekly"],
    ["/home", 0.9, "weekly"],
    ["/apply", 0.9, "weekly"],
    ["/chat", 0.9, "weekly"],
    ["/book", 0.7, "monthly"],
    ["/reviews", 0.7, "weekly"],
    ["/column", 0.7, "weekly"],
    ["/watch", 0.5, "weekly"],
    ["/free/love-score", 0.6, "monthly"],
    ["/free/mbti", 0.6, "monthly"],
    ["/free/no-send", 0.6, "monthly"],
    ["/free/zodiac", 0.6, "monthly"],
    ["/guide", 0.4, "monthly"],
    ["/business", 0.3, "yearly"],
    ["/privacy", 0.3, "yearly"],
    ["/refund", 0.3, "yearly"],
    /* 새 사업 PrivSafer */
    ["/PrivSafer", 0.9, "weekly"],
    ["/PrivSafer/terms.html", 0.2, "yearly"],
    ["/PrivSafer/privacy.html", 0.2, "yearly"],
    ["/PrivSafer/refund.html", 0.2, "yearly"],
  ];
  return [
    ...pages.map(([p, priority, changeFrequency]) => ({ url: `${SITE}${p}`, lastModified: now, changeFrequency, priority })),
    ...COLUMNS.map((c) => ({ url: `${SITE}/column/${c.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
