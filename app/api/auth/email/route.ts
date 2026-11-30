/**
 * 11/30 이메일 가입·로그인 (비밀번호 없이 링크로)
 * POST { email, next } → 30분짜리 링크를 메일로 보냄 (어떤 이메일이 회원인지 알 수 없게 늘 같은 응답)
 * GET  ?k=열쇠 → 링크 확인 → 가입/로그인 → 쿠키 → next 로
 * 이메일 주소는 주소창에 넣지 않는다 (열쇠만).
 */
import { NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { Resend } from "resend";
import { MEMBER_COOKIE, createMemberToken, memberCookieOptions, safeNext } from "@/lib/member-auth";
import { saveLoginKey, takeLoginKey, upsertMember } from "@/lib/member-store";
import { sanitizeSiteUrl } from "@/lib/delivery-rules";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const OK = { ok: true, message: "메일로 로그인 링크를 보냈어요. 30분 안에 눌러 주세요. 메일이 안 보이면 스팸함도 확인해 주세요." };

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as { email?: unknown; next?: unknown } | null;
  const email = typeof b?.email === "string" ? b.email.trim().toLowerCase().slice(0, 120) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ ok: false, message: "이메일 주소를 다시 확인해 주세요." }, { status: 400 });
  const next = safeNext(typeof b?.next === "string" ? b.next : "/me");
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  const site = sanitizeSiteUrl(process.env.SITE_URL) ?? "https://thewolha.com";
  if (!apiKey || !from) return NextResponse.json({ ok: false, message: "지금은 이메일 가입을 쓸 수 없어요. 카카오로 가입해 주세요." }, { status: 503 });

  const k = randomBytes(24).toString("hex");
  if (!(await saveLoginKey(k, { email, next, exp: Date.now() + 30 * 60000 }))) {
    return NextResponse.json({ ok: false, message: "잠시 후 다시 시도해 주세요." }, { status: 500 });
  }
  const link = `${site}/api/auth/email?k=${k}`;
  /* 같은 이메일은 2분에 한 번만 실제 발송 */
  const slot = Math.floor(Date.now() / 120000);
  const h = createHash("sha256").update(email).digest("hex").slice(0, 16);
  try {
    await new Resend(apiKey).emails.send(
      {
        from: `월하연 月下緣 <${from}>`,
        to: email,
        subject: "[월하연] 로그인 링크예요",
        text: `아래 링크를 누르면 월하연에 바로 로그인돼요. 처음이라면 가입도 함께 끝나요.\n\n${link}\n\n링크는 30분 동안 쓸 수 있어요.\n요청하지 않았다면 이 메일은 무시해 주세요.\n\n— 월하연 月下緣`,
        html: `<div style="font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:520px;margin:0 auto;padding:32px 20px;line-height:1.9;color:#2a2224"><p style="font-size:12px;letter-spacing:.25em;color:#8a6d3b">月下緣 · 월하연</p><p style="font-size:18px;font-weight:700">로그인 링크예요</p><p>아래 버튼을 누르면 월하연에 바로 로그인돼요.<br/>처음이라면 가입도 함께 끝나요.</p><p style="margin:24px 0"><a href="${link}" style="display:block;background:#8E2338;color:#fff;text-decoration:none;border-radius:14px;padding:15px 18px;font-weight:700;text-align:center">월하연 로그인 ›</a></p><p style="font-size:12px;color:#8d8779">링크는 30분 동안 쓸 수 있어요.<br/>요청하지 않았다면 이 메일은 무시해 주세요.</p></div>`,
      },
      { idempotencyKey: `member-login-${h}-${slot}` }
    );
  } catch {
    /* 발송 실패도 같은 응답 */
  }
  return NextResponse.json(OK);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const v = await takeLoginKey(url.searchParams.get("k") ?? "");
  if (!v) return NextResponse.redirect(new URL("/login?err=link", url));
  const id = `email_${createHash("sha256").update(`wh-member-email:${v.email}`).digest("hex").slice(0, 24)}`;
  const saved = await upsertMember({ id, nickname: v.email.split("@")[0].slice(0, 12), email: v.email, provider: "email" });
  const token = saved ? createMemberToken(id) : null;
  if (!token) return NextResponse.redirect(new URL("/login?err=save", url));
  const res = NextResponse.redirect(new URL(safeNext(v.next), url));
  res.cookies.set(MEMBER_COOKIE, token, memberCookieOptions());
  return res;
}
