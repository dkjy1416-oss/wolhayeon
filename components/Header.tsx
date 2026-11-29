"use client";

import BrandLogo from "@/components/BrandLogo";
import { useEffect, useState } from "react";
import Link from "next/link";

export default function Header({
  ctaHref = "/apply",
  ctaLabel = "리추얼 시작하기",
  hideCta = false,
}: {
  /** 오른쪽 버튼 이동 위치 (기본: 사연 쓰기 시작) */
  ctaHref?: string;
  ctaLabel?: string;
  /** 11/30: 오른쪽 버튼 숨김 (카톡 분석 화면) */
  hideCta?: boolean;
} = {}) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
        scrolled
          ? "bg-ink/80 backdrop-blur-md border-b border-gold-dim/20"
          : "bg-transparent border-b border-transparent"
      }`}
    >
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
        <BrandLogo />
        {!hideCta && (
        <Link
          href={ctaHref}
          className="rounded-full border border-gold-dim/40 px-4 py-2 text-sm text-ivory transition-colors hover:border-gold/70 hover:text-gold"
        >
          {ctaLabel}
        </Link>
        )}
      </div>
    </header>
  );
}
