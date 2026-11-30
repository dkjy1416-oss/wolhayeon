/** POST /api/auth/logout — 회원 로그아웃 */
import { NextResponse } from "next/server";
import { MEMBER_COOKIE } from "@/lib/member-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const res = NextResponse.redirect(new URL("/home", request.url), 303);
  res.cookies.set(MEMBER_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
