/**
 * 12/02 새 사업 PrivSafer (개인정보 안심 점검) — 주문·상담 저장소 (서버 전용)
 * - 랜딩: /PrivSafer (public/PrivSafer 정적 파일)
 * - 관리자: /admin/PrivSafer
 * - 저장: Supabase Storage 비공개 버킷 'privsafer-private' (orders/, contacts/)
 * - 가격은 public/PrivSafer/app.js 의 PRODUCTS 와 같게 유지 (부가세 별도 공급가)
 */
import "server-only";
import { randomBytes } from "crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const BUCKET = "privsafer-private";
let ready = false;

export const PS_PRODUCTS: Record<string, { name: string; price: number; unit: "1회" | "연" | "월" }> = {
  P1: { name: "정밀 점검", price: 99000, unit: "1회" },
  "P2-B": { name: "세팅 대행 베이직", price: 290000, unit: "1회" },
  "P2-S": { name: "세팅 대행 스탠다드", price: 440000, unit: "1회" },
  "P2-P": { name: "세팅 대행 프로", price: 590000, unit: "1회" },
  P3: { name: "안심 점검 마크", price: 190000, unit: "연" },
  P4: { name: "케어 플러스", price: 49000, unit: "월" },
};

export type PsStatus = "requested" | "ready" | "paid" | "active" | "cancelled";
export type PsOrder = {
  orderId: string;
  productId: string;
  productName: string;
  supply: number; // 공급가
  amount: number; // 부가세 포함
  status: PsStatus;
  mode: "request" | "toss";
  payMethod?: string;
  customer: { name: string; biz: string; email: string; phone: string; site: string };
  marketingAgree: boolean;
  createdAt: string;
  paidAt?: string;
  paymentKey?: string;
  memo?: string;
};
export type PsContact = { id: string; name: string; phone: string; site: string; msg: string; createdAt: string };

/** 기존 계약 고객 (운영자 등록) — 저장소와 별개로 항상 표시 */
export type PsContract = {
  id: string;
  biz: string;
  site: string;
  productId: string;
  productName: string;
  yearlySupply: number;
  years: number;
  start: string; // YYYY-MM-DD
  end: string;
  note: string;
};
export const PS_CONTRACTS: PsContract[] = [
  {
    id: "PS-C-20261101-MYOSOO",
    biz: "묘수사주",
    site: "https://myosoosaju.nexaiv1111.com/",
    productId: "P3",
    productName: "안심 점검 마크 (연)",
    yearlySupply: 190000,
    years: 10,
    start: "2026-11-01",
    end: "2036-10-31",
    note: "운영자 등록 · 10년 이용 (연 190,000원)",
  },
];

async function ensure() {
  if (ready) return;
  const sb = getSupabaseAdmin();
  const got = await sb.storage.getBucket(BUCKET);
  if (got.error) await sb.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 256 * 1024 });
  ready = true;
}

const clean = (v: unknown, n = 200) => (typeof v === "string" ? v.trim().slice(0, n) : "");

async function put(path: string, v: unknown) {
  await ensure();
  const r = await getSupabaseAdmin()
    .storage.from(BUCKET)
    .upload(path, new Blob([JSON.stringify(v)], { type: "application/json" }), { upsert: true, contentType: "application/json", cacheControl: "no-cache" });
  return !r.error;
}

async function get<T>(path: string): Promise<T | null> {
  await ensure();
  const r = await getSupabaseAdmin().storage.from(BUCKET).download(path);
  if (r.error || !r.data) return null;
  try {
    return JSON.parse(await r.data.text()) as T;
  } catch {
    return null;
  }
}

async function listDir<T>(dir: string, limit = 200): Promise<T[]> {
  await ensure();
  const r = await getSupabaseAdmin().storage.from(BUCKET).list(dir, { limit, sortBy: { column: "created_at", order: "desc" } });
  if (r.error || !r.data) return [];
  const out = await Promise.all(r.data.filter((f) => f.name.endsWith(".json")).map((f) => get<T>(`${dir}/${f.name}`)));
  return out.filter(Boolean) as T[];
}

const kstYmd = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, "");

export async function createOrder(body: Record<string, unknown>): Promise<PsOrder | null> {
  const productId = clean(body.productId, 10);
  const p = PS_PRODUCTS[productId];
  const c = (body.customer ?? {}) as Record<string, unknown>;
  const customer = { name: clean(c.name, 40), biz: clean(c.biz, 60), email: clean(c.email, 120).toLowerCase(), phone: clean(c.phone, 30), site: clean(c.site, 200) };
  if (!p || !customer.name || !customer.biz || !customer.phone || !customer.site || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) return null;
  const mode = body.mode === "request" ? "request" : "toss";
  const o: PsOrder = {
    orderId: `PS-${kstYmd()}-${randomBytes(4).toString("hex")}`,
    productId,
    productName: p.name,
    supply: p.price,
    amount: Math.round(p.price * 1.1),
    status: mode === "request" ? "requested" : "ready",
    mode,
    payMethod: clean(body.payMethod, 10),
    customer,
    marketingAgree: !!body.marketingAgree,
    createdAt: new Date().toISOString(),
  };
  return (await put(`orders/${o.orderId}.json`, o)) ? o : null;
}

export const getOrder = (id: string) => (/^PS-\d{8}-[a-f0-9]{8}$/.test(id) ? get<PsOrder>(`orders/${id}.json`) : Promise.resolve(null));
export const saveOrder = (o: PsOrder) => put(`orders/${o.orderId}.json`, o);
export const listOrders = () => listDir<PsOrder>("orders");

export async function createContact(body: Record<string, unknown>): Promise<boolean> {
  const c: PsContact = {
    id: `C-${kstYmd()}-${randomBytes(3).toString("hex")}`,
    name: clean(body.name, 60),
    phone: clean(body.phone, 30),
    site: clean(body.site, 200),
    msg: clean(body.msg, 2000),
    createdAt: new Date().toISOString(),
  };
  if (!c.name || !c.phone) return false;
  return put(`contacts/${c.id}.json`, c);
}
export const listContacts = () => listDir<PsContact>("contacts");
