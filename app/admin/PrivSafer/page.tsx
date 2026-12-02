import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { PS_CONTRACTS, PS_PRODUCTS, listContacts, listOrders, type PsStatus } from "@/lib/privsafer";

export const dynamic = "force-dynamic";

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const kst = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600000);
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)}`;
};
const STATUS: Record<PsStatus, [string, string]> = {
  requested: ["신청 접수 · 결제 전", "bg-[#3a3320] text-[#f3d98a]"],
  ready: ["결제창 진행 중", "bg-[#2a2f3a] text-[#bcd0f0]"],
  paid: ["결제 완료", "bg-[#1f3a2c] text-[#8ff0b8]"],
  active: ["이용 중", "bg-[#1f3a2c] text-[#8ff0b8]"],
  cancelled: ["취소", "bg-[#3a2020] text-[#f0a0a0]"],
};

/** 12/02 /admin/PrivSafer — PrivSafer 계약 고객·주문·상담 현황 */
export default async function AdminPrivSaferPage() {
  if (!(await isAdminAuthenticated())) redirect("/admin/login");
  const [orders, contacts] = await Promise.all([listOrders().catch(() => []), listContacts().catch(() => [])]);
  orders.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  contacts.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const paid = orders.filter((o) => o.status === "paid" || o.status === "active");
  const paidSum = paid.reduce((s, o) => s + o.amount, 0);
  const contractYear = PS_CONTRACTS.filter((c) => c.start <= today && today <= c.end).reduce((s, c) => s + c.yearlySupply, 0);
  const contractTotal = PS_CONTRACTS.reduce((s, c) => s + c.yearlySupply * c.years, 0);

  const card = "rounded-2xl border border-white/10 bg-white/[0.04] p-4";
  const th = "px-3 py-2 text-left text-[0.72rem] font-semibold text-ivory-dim whitespace-nowrap";
  const td = "px-3 py-2.5 align-top text-[0.82rem] whitespace-nowrap";

  return (
    <main className="mx-auto min-h-[100svh] w-full max-w-6xl px-5 pb-24 pt-8 text-ivory">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-display text-xl font-semibold">PrivSafer · 개인정보 안심 점검</h1>
        <Link href="/PrivSafer" target="_blank" className="text-[0.78rem] text-gold underline underline-offset-4">
          랜딩 페이지 열기 →
        </Link>
      </div>
      <p className="mb-6 mt-2 text-[0.74rem] text-ivory-dim">
        사업자 정보는 월하연과 같아요 · 지금 랜딩은 &lsquo;가입 신청만 받기&rsquo; 상태라 결제는 일어나지 않아요(토스 연동 승인 후 켜기).
      </p>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className={card}>
          <p className="text-[0.72rem] text-ivory-dim">계약 고객</p>
          <p className="mt-1 text-2xl font-bold">{PS_CONTRACTS.length}곳</p>
        </div>
        <div className={card}>
          <p className="text-[0.72rem] text-ivory-dim">올해 계약 매출 (공급가)</p>
          <p className="mt-1 text-2xl font-bold">{won(contractYear)}</p>
          <p className="mt-0.5 text-[0.7rem] text-ivory-dim">전체 계약 {won(contractTotal)}</p>
        </div>
        <div className={card}>
          <p className="text-[0.72rem] text-ivory-dim">사이트 가입 신청</p>
          <p className="mt-1 text-2xl font-bold">{orders.length}건</p>
          <p className="mt-0.5 text-[0.7rem] text-ivory-dim">결제 전 {orders.filter((o) => o.status === "requested").length}건</p>
        </div>
        <div className={card}>
          <p className="text-[0.72rem] text-ivory-dim">사이트 결제 완료</p>
          <p className="mt-1 text-2xl font-bold">{paid.length}건</p>
          <p className="mt-0.5 text-[0.7rem] text-ivory-dim">{won(paidSum)} (부가세 포함)</p>
        </div>
      </section>

      <h2 className="mt-9 text-[1rem] font-semibold">계약 고객</h2>
      <div className="mt-3 overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[820px]">
          <thead className="bg-white/[0.04]">
            <tr>
              <th className={th}>상호</th>
              <th className={th}>사이트</th>
              <th className={th}>상품</th>
              <th className={th}>연 금액 (공급가)</th>
              <th className={th}>기간</th>
              <th className={th}>진행</th>
              <th className={th}>다음 재점검</th>
            </tr>
          </thead>
          <tbody>
            {PS_CONTRACTS.map((c) => {
              const startY = Number(c.start.slice(0, 4));
              const nowY = Number(today.slice(0, 4));
              const yearNo = Math.min(c.years, Math.max(1, nowY - startY + (today.slice(5) >= c.start.slice(5) ? 1 : 0)));
              const nextCheck = `${startY + yearNo}${c.start.slice(4)}`;
              return (
                <tr key={c.id} className="border-t border-white/10">
                  <td className={`${td} font-semibold`}>{c.biz}</td>
                  <td className={td}>
                    <a href={c.site} target="_blank" rel="noopener noreferrer" className="text-gold underline underline-offset-2">
                      {c.site.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                    </a>
                  </td>
                  <td className={td}>{c.productName}</td>
                  <td className={td}>
                    {won(c.yearlySupply)}
                    <span className="block text-[0.7rem] text-ivory-dim">부가세 포함 {won(Math.round(c.yearlySupply * 1.1))}</span>
                  </td>
                  <td className={td}>
                    {c.start} ~ {c.end}
                    <span className="block text-[0.7rem] text-ivory-dim">{c.years}년 · 총 {won(c.yearlySupply * c.years)}</span>
                  </td>
                  <td className={td}>
                    <span className="rounded-full bg-[#1f3a2c] px-2 py-0.5 text-[0.72rem] text-[#8ff0b8]">이용 중</span>
                    <span className="mt-1 block text-[0.7rem] text-ivory-dim">
                      {yearNo}/{c.years}년차
                    </span>
                  </td>
                  <td className={td}>{nextCheck}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2 className="mt-9 text-[1rem] font-semibold">사이트 가입 신청 · 주문</h2>
      {orders.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center text-[0.84rem] text-ivory-dim">아직 들어온 신청이 없어요.</p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[980px]">
            <thead className="bg-white/[0.04]">
              <tr>
                <th className={th}>신청 시각</th>
                <th className={th}>주문번호</th>
                <th className={th}>상태</th>
                <th className={th}>상품</th>
                <th className={th}>금액 (부가세 포함)</th>
                <th className={th}>상호 · 담당자</th>
                <th className={th}>연락처</th>
                <th className={th}>사이트</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const [label, cls] = STATUS[o.status] ?? STATUS.requested;
                return (
                  <tr key={o.orderId} className="border-t border-white/10">
                    <td className={td}>{kst(o.createdAt)}</td>
                    <td className={`${td} font-mono text-[0.74rem]`}>{o.orderId}</td>
                    <td className={td}>
                      <span className={`rounded-full px-2 py-0.5 text-[0.72rem] ${cls}`}>{label}</span>
                    </td>
                    <td className={td}>
                      {o.productName}
                      <span className="block text-[0.7rem] text-ivory-dim">/{PS_PRODUCTS[o.productId]?.unit ?? ""}</span>
                    </td>
                    <td className={td}>{won(o.amount)}</td>
                    <td className={td}>
                      {o.customer.biz}
                      <span className="block text-[0.7rem] text-ivory-dim">{o.customer.name}</span>
                    </td>
                    <td className={td}>
                      {o.customer.phone}
                      <span className="block text-[0.7rem] text-ivory-dim">{o.customer.email}</span>
                    </td>
                    <td className={td}>
                      <a href={o.customer.site} target="_blank" rel="noopener noreferrer nofollow" className="text-gold underline underline-offset-2">
                        {o.customer.site.replace(/^https?:\/\//, "").slice(0, 40)}
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mt-9 text-[1rem] font-semibold">상담 신청</h2>
      {contacts.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center text-[0.84rem] text-ivory-dim">아직 들어온 상담 신청이 없어요.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {contacts.map((c) => (
            <li key={c.id} className={card}>
              <p className="text-[0.84rem] font-semibold">
                {c.name} · {c.phone} <span className="ml-2 text-[0.72rem] font-normal text-ivory-dim">{kst(c.createdAt)}</span>
              </p>
              {c.site && <p className="mt-0.5 text-[0.76rem] text-gold">{c.site}</p>}
              {c.msg && <p className="mt-1.5 whitespace-pre-wrap text-[0.82rem] text-ivory-dim">{c.msg}</p>}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
