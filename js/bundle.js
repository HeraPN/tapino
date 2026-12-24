(() => {
"use strict";
/* ===== js/core.js ===== */
const faNum = (n) =>
Number(n || 0).toLocaleString("fa-IR", { maximumFractionDigits: 0 });
const formatPrice = (n) => `${faNum(Math.round(Number(n) || 0))} تومان`;
function roundPrice(price, step = 1000) {
if (!step || step <= 1) return Math.round(price);
return Math.round(price / step) * step;
}
/** Bulk price change. mode: 'percent' | 'fixed'. Returns new items array. */
function bulkPriceChange(items, { mode = "percent", value = 0, roundStep = 1000, category = null } = {}) {
return items.map((item) => {
if (category && item.category !== category) return { ...item };
const raw = mode === "percent" ? item.price * (1 + value / 100) : item.price + value;
return { ...item, price: Math.max(0, roundPrice(raw, roundStep)) };
});
}
function cartTotals(cart, items, { serviceRate = 0.1, taxRate = 0.1 } = {}) {
const byId = new Map(items.map((i) => [i.id, i]));
let subtotal = 0;
let count = 0;
for (const line of cart) {
const item = byId.get(line.id);
if (!item) continue;
const addons = (line.addons || []).reduce((s, a) => s + (a.price || 0), 0);
subtotal += (item.price + addons) * line.qty;
count += line.qty;
}
const service = Math.round(subtotal * serviceRate);
const tax = Math.round((subtotal + service) * taxRate);
return { subtotal, service, tax, total: subtotal + service + tax, count };
}
function splitBill(total, people) {
const n = Math.max(1, Math.floor(people) || 1);
return Math.ceil(total / n / 1000) * 1000;
}
const normalize = (s) =>
String(s || "")
.replace(/[ي]/g, "ی")
.replace(/[ك]/g, "ک")
.replace(/\s+/g, " ")
.trim()
.toLowerCase();
function filterItems(items, { query = "", category = "همه", tag = null, onlyAvailable = false, sort = "popular" } = {}) {
const q = normalize(query);
let out = items.filter((item) => {
if (category !== "همه" && item.category !== category) return false;
if (tag && !(item.tags || []).includes(tag)) return false;
if (onlyAvailable && !item.available) return false;
if (q) {
const hay = normalize(`${item.name} ${item.desc || ""} ${(item.ingredients || []).join(" ")}`);
if (!hay.includes(q)) return false;
}
return true;
});
const sorters = {
popular: (a, b) => (b.popularity || 0) - (a.popularity || 0),
"price-asc": (a, b) => a.price - b.price,
"price-desc": (a, b) => b.price - a.price,
name: (a, b) => a.name.localeCompare(b.name, "fa"),
};
return out.sort(sorters[sort] || sorters.popular);
}
function marginOf(item) {
if (!item.price) return 0;
return (item.price - (item.cost || 0)) / item.price;
}
/** Menu engineering: star / plowhorse / puzzle / dog based on margin + popularity. */
function menuEngineering(items) {
if (!items.length) return [];
const avgMargin = items.reduce((s, i) => s + marginOf(i), 0) / items.length;
const avgPop = items.reduce((s, i) => s + (i.popularity || 0), 0) / items.length;
return items.map((item) => {
const highMargin = marginOf(item) >= avgMargin;
const highPop = (item.popularity || 0) >= avgPop;
const kind = highMargin && highPop ? "star" : !highMargin && highPop ? "plowhorse" : highMargin ? "puzzle" : "dog";
const advice = {
star: "ستاره منو؛ جایش را حفظ کن و عکسش را بهتر کن.",
plowhorse: "پرفروش ولی کم‌سود؛ هزینه مواد یا قیمت را بازبینی کن.",
puzzle: "پرسود ولی کم‌فروش؛ توضیح و جای نمایشش را بهتر کن.",
dog: "کم‌فروش و کم‌سود؛ حذف یا جایگزینی‌اش را بررسی کن.",
}[kind];
return { id: item.id, name: item.name, kind, advice, margin: marginOf(item), popularity: item.popularity || 0 };
});
}
function isOpenNow(hours, now = new Date()) {
if (!hours || !hours.open || !hours.close) return null;
const toMin = (t) => {
const [h, m] = t.split(":").map(Number);
return h * 60 + (m || 0);
};
const cur = now.getHours() * 60 + now.getMinutes();
const open = toMin(hours.open);
let close = toMin(hours.close);
if (close <= open) close += 24 * 60; // closes after midnight
const curAdj = cur < open && close > 24 * 60 ? cur + 24 * 60 : cur;
return curAdj >= open && curAdj < close;
}
function shortCode(cafeSlug, table) {
return `${String(cafeSlug || "tapino").toLowerCase().replace(/[^a-z0-9-]/g, "")}-${table}`;
}
function validateItem(item) {
const errors = [];
if (!item.name || !item.name.trim()) errors.push("نام آیتم لازم است.");
if (!item.category) errors.push("دسته‌بندی لازم است.");
if (String(item.name || "").length > LIMITS.name) errors.push("نام آیتم خیلی طولانی است.");
if (String(item.desc || "").length > LIMITS.desc) errors.push("توضیح آیتم خیلی طولانی است.");
if (!(Number(item.price) > 0)) errors.push("قیمت باید بیشتر از صفر باشد.");
if (Number(item.price) > LIMITS.price) errors.push("قیمت بیش از حد بزرگ است.");
if (item.cost != null && Number(item.cost) < 0) errors.push("هزینه مواد نمی‌تواند منفی باشد.");
return errors;
}
/* ---------- security helpers ---------- */
/** Escape any user-supplied text before putting it into HTML (XSS guard). */
function escapeHtml(value) {
return String(value ?? "").replace(/[&<>"']/g, (c) => ({
"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));
}
const LIMITS = { name: 80, category: 60, desc: 300, tag: 30, price: 100_000_000, items: 500 };
/** Ids that are safe inside HTML attributes / selectors without escaping surprises. */
function isSafeId(id) {
return /^[A-Za-z0-9_-]{1,64}$/.test(String(id ?? ""));
}
function clampNumber(value, min, max, fallback = 0) {
const n = Number(value);
if (!Number.isFinite(n)) return fallback;
return Math.min(max, Math.max(min, n));
}
const cleanText = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
const cleanList = (v, maxItems = 12) =>
(Array.isArray(v) ? v : []).slice(0, maxItems).map((x) => cleanText(x, LIMITS.tag)).filter(Boolean);
/**
* Sanitize one menu item coming from untrusted input (JSON import, storage).
* Returns null for items that cannot be made safe/valid.
*/
function sanitizeItem(raw, index = 0) {
if (!raw || typeof raw !== "object") return null;
const item = {
id: isSafeId(raw.id) ? String(raw.id) : `item-imported-${index + 1}`,
name: cleanText(raw.name, LIMITS.name),
category: cleanText(raw.category, LIMITS.category) || "بدون دسته",
desc: cleanText(raw.desc, LIMITS.desc),
price: Math.round(clampNumber(raw.price, 0, LIMITS.price)),
cost: Math.round(clampNumber(raw.cost, 0, LIMITS.price)),
popularity: Math.round(clampNumber(raw.popularity, 0, 100, 50)),
available: raw.available !== false,
tags: cleanList(raw.tags),
ingredients: cleanList(raw.ingredients),
allergens: cleanList(raw.allergens),
prepMin: Math.round(clampNumber(raw.prepMin, 0, 240, 5)),
kcal: Math.round(clampNumber(raw.kcal, 0, 10000)),
hue: Math.round(clampNumber(raw.hue, 0, 360, 35)),
icon: ["cup", "tea", "glass", "plate", "burger", "cake"].includes(raw.icon) ? raw.icon : "plate",
};
return item.name && item.price > 0 ? item : null;
}
/** Sanitize a whole imported menu; caps count and drops invalid items. */
function sanitizeItems(rawItems) {
if (!Array.isArray(rawItems)) return [];
const seen = new Set();
const out = [];
for (const [i, raw] of rawItems.slice(0, LIMITS.items).entries()) {
const item = sanitizeItem(raw, i);
if (!item) continue;
if (seen.has(item.id)) item.id = `${item.id}-${i + 1}`;
seen.add(item.id);
out.push(item);
}
return out;
}
/* ===== js/data.js ===== */
const SAMPLE_CAFE = {
name: "کافه تاپینو",
slug: "tapino-cafe",
type: "کافه‌رستوران",
city: "تهران",
address: "خیابان ولیعصر، بالاتر از پارک ساعی، پلاک ۱۲",
phone: "۰۲۱-۸۸۷۷۶۶۵۵",
instagram: "tapino.cafe",
wifi: "tapino1404",
hours: { open: "08:00", close: "23:30" },
serviceRate: 0.1,
taxRate: 0.1,
orderNote: "برای ثبت سفارش، انتخاب‌هات رو به گارسون نشون بده یا از همین صفحه درخواستت رو بفرست.",
};
const CATEGORIES = ["همه", "قهوه و نوشیدنی گرم", "نوشیدنی سرد", "صبحانه", "غذای اصلی", "کیک و دسر"];
const SAMPLE_ITEMS = [
{ id: "latte", name: "لاته", category: "قهوه و نوشیدنی گرم", price: 145000, cost: 52000, popularity: 96, available: true, tags: ["پرفروش"], desc: "اسپرسوی دوبل با شیر بخارخورده و فوم لطیف؛ انتخاب همیشگی صبح‌ها.", ingredients: ["اسپرسو", "شیر"], allergens: ["لبنیات"], prepMin: 5, kcal: 180, hue: 32, icon: "cup" },
{ id: "espresso", name: "اسپرسو", category: "قهوه و نوشیدنی گرم", price: 95000, cost: 30000, popularity: 78, available: true, tags: [], desc: "شات غلیظ و خوش‌عطر از دانه تازه‌برشت؛ برای شروع یک روز جدی.", ingredients: ["قهوه عربیکا"], allergens: [], prepMin: 3, kcal: 5, hue: 24, icon: "cup" },
{ id: "cappuccino", name: "کاپوچینو", category: "قهوه و نوشیدنی گرم", price: 140000, cost: 50000, popularity: 84, available: true, tags: [], desc: "تعادل اسپرسو، شیر و فوم غلیظ با کمی پودر کاکائو.", ingredients: ["اسپرسو", "شیر", "کاکائو"], allergens: ["لبنیات"], prepMin: 5, kcal: 150, hue: 28, icon: "cup" },
{ id: "herbal-tea", name: "دمنوش گل‌گاوزبان", category: "قهوه و نوشیدنی گرم", price: 110000, cost: 28000, popularity: 55, available: true, tags: ["گیاهی"], desc: "دمنوش آرام‌بخش سنتی با لیمو عمانی و نبات.", ingredients: ["گل‌گاوزبان", "لیمو عمانی"], allergens: [], prepMin: 8, kcal: 40, hue: 265, icon: "tea" },
{ id: "iced-latte", name: "آیس لاته", category: "نوشیدنی سرد", price: 155000, cost: 56000, popularity: 91, available: true, tags: ["پرفروش"], desc: "اسپرسو روی شیر سرد و یخ؛ خنک، سبک و همیشه جواب می‌ده.", ingredients: ["اسپرسو", "شیر", "یخ"], allergens: ["لبنیات"], prepMin: 4, kcal: 160, hue: 200, icon: "glass" },
{ id: "mojito", name: "موهیتو بدون الکل", category: "نوشیدنی سرد", price: 165000, cost: 48000, popularity: 73, available: true, tags: ["گیاهی", "جدید"], desc: "نعنای تازه، لیموترش و سودا؛ طراوت خالص برای روزهای گرم.", ingredients: ["نعنا", "لیمو", "سودا"], allergens: [], prepMin: 5, kcal: 120, hue: 150, icon: "glass" },
{ id: "orange-juice", name: "آب پرتقال طبیعی", category: "نوشیدنی سرد", price: 150000, cost: 70000, popularity: 62, available: false, tags: ["گیاهی"], desc: "پرتقال تازه همان روز، بدون شکر افزوده.", ingredients: ["پرتقال"], allergens: [], prepMin: 5, kcal: 140, hue: 36, icon: "glass" },
{ id: "iranian-breakfast", name: "صبحانه ایرانی", category: "صبحانه", price: 320000, cost: 150000, popularity: 88, available: true, tags: ["پرفروش", "پیشنهاد سرآشپز"], desc: "نان تازه، پنیر، گردو، عسل، کره، مربا و چای؛ دورهمی‌ترین شروع روز.", ingredients: ["نان", "پنیر", "گردو", "عسل"], allergens: ["گلوتن", "لبنیات", "مغزها"], prepMin: 12, kcal: 720, hue: 42, icon: "plate" },
{ id: "omelette", name: "املت گوجه", category: "صبحانه", price: 210000, cost: 82000, popularity: 80, available: true, tags: ["تند"], desc: "املت خوش‌رنگ با گوجه تازه و فلفل؛ با نان سنگک داغ.", ingredients: ["تخم‌مرغ", "گوجه", "فلفل"], allergens: ["تخم‌مرغ", "گلوتن"], prepMin: 10, kcal: 450, hue: 12, icon: "plate" },
{ id: "pasta-alfredo", name: "پاستا آلفردو", category: "غذای اصلی", price: 460000, cost: 210000, popularity: 93, available: true, tags: ["پرفروش"], desc: "پاستای خامه‌ای با مرغ گریل و پارمزان؛ سیرکننده و محبوب.", ingredients: ["پاستا", "مرغ", "خامه", "پارمزان"], allergens: ["گلوتن", "لبنیات"], prepMin: 18, kcal: 860, hue: 45, icon: "plate" },
{ id: "burger", name: "برگر تاپینو", category: "غذای اصلی", price: 520000, cost: 270000, popularity: 86, available: true, tags: ["پیشنهاد سرآشپز"], desc: "گوشت تازه، پنیر چدار، سس مخصوص و سیب‌زمینی سرخ‌کرده.", ingredients: ["گوشت", "چدار", "نان برگر"], allergens: ["گلوتن", "لبنیات"], prepMin: 16, kcal: 980, hue: 20, icon: "burger" },
{ id: "caesar-salad", name: "سالاد سزار", category: "غذای اصلی", price: 380000, cost: 165000, popularity: 69, available: true, tags: [], desc: "کاهوی تازه، مرغ گریل، کروتان و سس سزار خانگی.", ingredients: ["کاهو", "مرغ", "پارمزان"], allergens: ["گلوتن", "لبنیات", "تخم‌مرغ"], prepMin: 12, kcal: 420, hue: 110, icon: "plate" },
{ id: "chocolate-cake", name: "کیک شکلاتی", category: "کیک و دسر", price: 175000, cost: 62000, popularity: 90, available: true, tags: ["پرفروش"], desc: "کیک مرطوب شکلاتی با گاناش؛ کنار قهوه یک ترکیب برنده است.", ingredients: ["شکلات", "کره", "تخم‌مرغ"], allergens: ["گلوتن", "لبنیات", "تخم‌مرغ"], prepMin: 3, kcal: 480, hue: 18, icon: "cake" },
{ id: "cheesecake", name: "چیزکیک نیویورکی", category: "کیک و دسر", price: 195000, cost: 78000, popularity: 76, available: true, tags: ["جدید"], desc: "چیزکیک لطیف با پایه بیسکویتی و سس توت‌فرنگی.", ingredients: ["پنیر خامه‌ای", "بیسکویت", "توت‌فرنگی"], allergens: ["گلوتن", "لبنیات"], prepMin: 3, kcal: 520, hue: 340, icon: "cake" },
];
const ADDONS = [
{ id: "extra-shot", name: "شات اضافه اسپرسو", price: 45000 },
{ id: "oat-milk", name: "شیر جو دوسر", price: 35000 },
{ id: "extra-cheese", name: "پنیر اضافه", price: 40000 },
];
/* ===== js/config.js ===== */
const SUPABASE_CONFIG = {
url: "",
anonKey: "",
};
/* ===== js/supabase-client.js ===== */
const SESSION_KEY = "tapino-session-v2";
function isConfigured(config) {
if (!config) return false;
const url = String(config.url || "").trim();
const key = String(config.anonKey || "").trim();
if (!url || !key) return false;
if (/YOUR-PROJECT|example|placeholder/i.test(url) || /placeholder/i.test(key)) return false;
try {
const u = new URL(url);
return u.protocol === "https:" && u.hostname.endsWith(".supabase.co");
} catch {
return false;
}
}
function modeOf(config) {
return isConfigured(config) ? "real" : "demo";
}
/** Admin guard decision: demo is open (sample data), real needs a session. */
function canAccessAdmin(mode, session) {
if (mode === "demo") return true;
return Boolean(session && session.access_token && session.user && session.user.id);
}
function normalizeSlug(raw) {
return String(raw || "")
.trim()
.toLowerCase()
.replace(/[^a-z0-9-]+/g, "-")
.replace(/-+/g, "-")
.replace(/^-+|-+$/g, "")
.slice(0, 60);
}
function isValidSlug(slug) {
return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug || "") && slug.length >= 3 && slug.length <= 60;
}
/**
* Cafe slug may arrive as ?cafe=slug (before the hash, e.g. on an NFC card)
* or inside the hash route: #/menu?cafe=slug&table=5
*/
function parseCafeSlug(search = "", hash = "") {
const fromSearch = new URLSearchParams(String(search).replace(/^\?/, "")).get("cafe");
if (fromSearch) return normalizeSlug(fromSearch);
const qs = String(hash).split("?")[1] || "";
const fromHash = new URLSearchParams(qs).get("cafe");
return fromHash ? normalizeSlug(fromHash) : "";
}
function customerMenuUrl(origin, pathname, slug, table) {
const base = `${origin}${pathname}#/menu?cafe=${encodeURIComponent(slug)}`;
return table ? `${base}&table=${encodeURIComponent(table)}` : base;
}
/** DB cafe row → app cafe shape. Never carries owner_id to the customer UI. */
function mapCafeRow(row) {
if (!row) return null;
return {
id: row.id,
name: row.name || "",
slug: row.slug || "",
type: row.type || "کافه",
city: row.city || "",
address: row.address || "",
phone: row.phone || "",
instagram: row.instagram || "",
wifi: row.wifi_password || "",
hours: { open: row.open_time || "08:00", close: row.close_time || "23:30" },
serviceRate: Number(row.service_rate ?? 0.1),
taxRate: Number(row.tax_rate ?? 0.1),
orderNote: row.order_note || "",
isPublished: Boolean(row.is_published),
};
}
function cafeToRow(cafe) {
return {
name: cafe.name,
slug: normalizeSlug(cafe.slug),
type: cafe.type || "کافه",
city: cafe.city || "",
address: cafe.address || "",
phone: cafe.phone || "",
instagram: cafe.instagram || "",
wifi_password: cafe.wifi || "",
open_time: cafe.hours?.open || "08:00",
close_time: cafe.hours?.close || "23:30",
service_rate: Number(cafe.serviceRate ?? 0.1),
tax_rate: Number(cafe.taxRate ?? 0.1),
order_note: cafe.orderNote || "",
is_published: Boolean(cafe.isPublished),
};
}
/** DB menu item row → app item shape. Public rows have no cost → cost stays 0. */
function mapItemRow(row, categoryName = "") {
return {
id: row.id,
cafeId: row.cafe_id,
categoryId: row.category_id || null,
name: row.name || "",
category: categoryName || row.category || "",
price: Number(row.price) || 0,
cost: Number(row.cost) || 0,
popularity: Number(row.popularity ?? 50),
available: row.is_available !== false,
tags: row.tags || [],
desc: row.description || "",
ingredients: row.ingredients || [],
allergens: row.allergens || [],
prepMin: Number(row.prep_minutes ?? 5),
kcal: Number(row.kcal) || 0,
hue: Number(row.hue ?? 35),
icon: row.icon || "plate",
sortOrder: Number(row.sort_order) || 0,
};
}
function itemToRow(item, cafeId, categoryId = null) {
return {
cafe_id: cafeId,
category_id: categoryId,
name: item.name,
description: item.desc || "",
price: Math.round(Number(item.price) || 0),
cost: Math.round(Number(item.cost) || 0),
popularity: Math.min(100, Math.max(0, Math.round(Number(item.popularity ?? 50)))),
is_available: item.available !== false,
tags: item.tags || [],
ingredients: item.ingredients || [],
allergens: item.allergens || [],
prep_minutes: Math.max(0, Math.round(Number(item.prepMin ?? 5))),
kcal: Math.max(0, Math.round(Number(item.kcal) || 0)),
hue: Math.min(360, Math.max(0, Math.round(Number(item.hue ?? 35)))),
icon: item.icon || "plate",
sort_order: Math.round(Number(item.sortOrder) || 0),
};
}
const PUBLIC_CAFE_COLUMNS =
"id,name,slug,type,city,address,phone,instagram,wifi_password,open_time,close_time,service_rate,tax_rate,order_note,is_published";
const PUBLIC_ITEM_COLUMNS =
"id,cafe_id,category_id,name,description,price,popularity,is_available,tags,ingredients,allergens,prep_minutes,kcal,hue,icon,sort_order";
const OWNER_ITEM_COLUMNS = `${PUBLIC_ITEM_COLUMNS},cost`;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => UUID_RE.test(String(v ?? ""));
/**
* Validate/sanitize a customer table request before it leaves the browser.
* The database repeats these checks (constraints + RLS); this layer only
* fails fast with a friendly message and strips anything unexpected.
*/
function sanitizeTableRequest({ cafeId, table, type, total = 0, items = [] } = {}) {
if (!isUuid(cafeId)) throw new Error("شناسه کافه معتبر نیست");
if (!["waiter", "bill", "order"].includes(type)) throw new Error("نوع درخواست معتبر نیست");
const tableNumber = Math.floor(Number(table));
if (!Number.isFinite(tableNumber) || tableNumber < 1 || tableNumber > 999) {
throw new Error("شماره میز معتبر نیست");
}
const cleanItems = (Array.isArray(items) ? items : []).slice(0, 50).map((l) => ({
id: String(l?.id ?? "").slice(0, 64),
qty: Math.min(99, Math.max(1, Math.floor(Number(l?.qty)) || 1)),
addons: (Array.isArray(l?.addons) ? l.addons : []).slice(0, 10).map((a) => String(a).slice(0, 64)),
})).filter((l) => /^[A-Za-z0-9_-]+$/.test(l.id));
return {
cafe_id: cafeId,
table_number: tableNumber,
type,
total: Math.min(100_000_000, Math.max(0, Math.round(Number(total) || 0))),
items: cleanItems,
status: "new",
};
}
function friendlyAuthError(message = "") {
const m = String(message).toLowerCase();
if (m.includes("invalid login credentials")) return "ایمیل یا رمز عبور اشتباه است.";
if (m.includes("already registered") || m.includes("already exists")) return "با این ایمیل قبلاً ثبت‌نام شده؛ وارد شو.";
if (m.includes("password should be at least")) return "رمز عبور باید حداقل ۶ حرف باشد.";
if (m.includes("email not confirmed")) return "اول ایمیلت را از لینکی که برایت فرستاده شده تأیید کن، بعد وارد شو.";
if (m.includes("rate limit") || m.includes("too many")) return "تلاش‌ها زیاد شده؛ چند دقیقه صبر کن و دوباره امتحان کن.";
if (m.includes("failed to fetch") || m.includes("network")) return "اتصال به سرور برقرار نشد؛ اینترنت را بررسی کن و دوباره امتحان کن.";
return "یک خطا پیش آمد؛ دوباره امتحان کن.";
}
function defaultStorage() {
try {
return typeof localStorage !== "undefined" ? localStorage : null;
} catch {
return null;
}
}
function createDataLayer(config, { fetchImpl, storage } = {}) {
const mode = modeOf(config);
const doFetch = fetchImpl || ((...args) => fetch(...args));
const store = storage === undefined ? defaultStorage() : storage;
const base = mode === "real" ? String(config.url).trim().replace(/\/+$/, "") : "";
const anonKey = mode === "real" ? String(config.anonKey).trim() : "";
let session = null;
try {
session = store ? JSON.parse(store.getItem(SESSION_KEY)) : null;
} catch {
session = null;
}
if (session && session.expires_at && session.expires_at * 1000 < Date.now()) session = null;
const persistSession = () => {
if (!store) return;
if (session) store.setItem(SESSION_KEY, JSON.stringify(session));
else store.removeItem(SESSION_KEY);
};
async function request(path, { method = "GET", body, token, prefer } = {}) {
const headers = {
apikey: anonKey,
Authorization: `Bearer ${token || anonKey}`,
"Content-Type": "application/json",
};
if (prefer) headers.Prefer = prefer;
let res;
try {
res = await doFetch(`${base}${path}`, {
method,
headers,
body: body === undefined ? undefined : JSON.stringify(body),
});
} catch (err) {
throw new Error(friendlyAuthError(err?.message || "network"));
}
const text = await res.text();
let data = null;
try { data = text ? JSON.parse(text) : null; } catch { data = text; }
if (!res.ok) {
const msg = data?.msg || data?.message || data?.error_description || data?.error || `HTTP ${res.status}`;
const err = new Error(friendlyAuthError(msg));
err.status = res.status;
err.raw = msg;
throw err;
}
return data;
}
const authToken = () => session?.access_token;
const rest = (path, opts = {}) => request(`/rest/v1${path}`, { token: authToken(), ...opts });
const publicRest = (path, opts = {}) => request(`/rest/v1${path}`, { token: anonKey, ...opts });
function adoptSession(data) {
if (data && data.access_token) {
session = {
access_token: data.access_token,
refresh_token: data.refresh_token,
expires_at: data.expires_at,
user: data.user ? { id: data.user.id, email: data.user.email } : null,
};
persistSession();
}
return session;
}
return {
mode,
isReal: mode === "real",
getSession: () => session,
canAccessAdmin: () => canAccessAdmin(mode, session),
async signUp(email, password) {
const data = await request("/auth/v1/signup", { method: "POST", body: { email, password } });
adoptSession(data);
return { session, needsEmailConfirmation: !session };
},
async signIn(email, password) {
const data = await request("/auth/v1/token?grant_type=password", {
method: "POST",
body: { email, password },
});
adoptSession(data);
return session;
},
async signOut() {
try {
if (session) await request("/auth/v1/logout", { method: "POST", token: authToken() });
} catch { /* local sign-out still proceeds */ }
session = null;
persistSession();
},
/** The logged-in manager's own cafe (RLS returns only theirs), or null. */
async getMyCafe() {
const rows = await rest("/cafes?select=*&order=created_at.asc&limit=1");
return rows?.length ? mapCafeRow(rows[0]) : null;
},
async createCafe({ name, slug }) {
name = String(name ?? "").trim().slice(0, 80);
if (!name) throw new Error("نام کافه لازم است");
if (!isValidSlug(normalizeSlug(slug))) throw new Error("شناسه لینک معتبر نیست");
const rows = await rest("/cafes", {
method: "POST",
prefer: "return=representation",
body: { name, slug: normalizeSlug(slug), owner_id: session.user.id },
});
return mapCafeRow(rows[0]);
},
async saveCafe(cafe) {
const rows = await rest(`/cafes?id=eq.${encodeURIComponent(cafe.id)}`, {
method: "PATCH",
prefer: "return=representation",
body: cafeToRow(cafe),
});
return mapCafeRow(rows[0]);
},
async listCategories(cafeId) {
return rest(`/categories?cafe_id=eq.${encodeURIComponent(cafeId)}&select=id,name,sort_order&order=sort_order.asc,created_at.asc`);
},
async ensureCategory(cafeId, name, sortOrder = 0) {
const existing = await rest(
`/categories?cafe_id=eq.${encodeURIComponent(cafeId)}&name=eq.${encodeURIComponent(name)}&select=id,name,sort_order&limit=1`,
);
if (existing?.length) return existing[0];
const rows = await rest("/categories", {
method: "POST",
prefer: "return=representation",
body: { cafe_id: cafeId, name, sort_order: sortOrder },
});
return rows[0];
},
/** Owner view: includes private cost. RLS limits rows to own cafe. */
async listMyItems(cafeId) {
const [cats, rows] = await Promise.all([
this.listCategories(cafeId),
rest(`/menu_items?cafe_id=eq.${encodeURIComponent(cafeId)}&select=${OWNER_ITEM_COLUMNS}&order=sort_order.asc,created_at.asc`),
]);
const catName = new Map(cats.map((c) => [c.id, c.name]));
return {
categories: cats.map((c) => c.name),
items: rows.map((r) => mapItemRow(r, catName.get(r.category_id) || "")),
};
},
async saveItem(item, cafeId) {
const cat = item.category ? await this.ensureCategory(cafeId, item.category) : null;
const row = itemToRow(item, cafeId, cat?.id || null);
const isUuid = /^[0-9a-f-]{36}$/i.test(item.id || "");
const rows = isUuid
? await rest(`/menu_items?id=eq.${encodeURIComponent(item.id)}`, { method: "PATCH", prefer: "return=representation", body: row })
: await rest("/menu_items", { method: "POST", prefer: "return=representation", body: row });
return mapItemRow(rows[0], item.category);
},
async deleteItem(id) {
await rest(`/menu_items?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
},
async listMyRequests(cafeId) {
const rows = await rest(
`/table_requests?cafe_id=eq.${encodeURIComponent(cafeId)}&select=id,table_number,type,total,items,status,created_at&order=created_at.desc&limit=50`,
);
return rows.map((r) => ({
id: r.id, table: r.table_number, type: r.type, total: Number(r.total) || 0,
items: r.items || [], status: r.status, at: r.created_at,
}));
},
async markRequestDone(id) {
await rest(`/table_requests?id=eq.${encodeURIComponent(id)}`, {
method: "PATCH", prefer: "return=minimal", body: { status: "done" },
});
},
/** Customer view: published cafe + menu via anon key. No login, no cost. */
async loadPublicMenu(slug) {
const cafes = await publicRest(
`/cafes?slug=eq.${encodeURIComponent(normalizeSlug(slug))}&is_published=eq.true&select=${PUBLIC_CAFE_COLUMNS}&limit=1`,
);
if (!cafes?.length) return null;
const cafe = mapCafeRow(cafes[0]);
const [cats, rows] = await Promise.all([
publicRest(`/categories?cafe_id=eq.${encodeURIComponent(cafe.id)}&select=id,name,sort_order&order=sort_order.asc,created_at.asc`),
publicRest(`/menu_items?cafe_id=eq.${encodeURIComponent(cafe.id)}&select=${PUBLIC_ITEM_COLUMNS}&order=sort_order.asc,created_at.asc`),
]);
const catName = new Map(cats.map((c) => [c.id, c.name]));
return {
cafe,
categories: cats.map((c) => c.name),
items: rows.map((r) => mapItemRow(r, catName.get(r.category_id) || "")),
};
},
/** Customer creates a waiter/bill/order request (insert-only for anon). */
async createTableRequest(request) {
await publicRest("/table_requests", {
method: "POST",
prefer: "return=minimal",
body: sanitizeTableRequest(request),
});
},
};
}
/* ===== js/app.js ===== */
const db = createDataLayer(SUPABASE_CONFIG);
const IS_REAL = db.isReal;
let adminCafeLoaded = false;
let publicCafeId = null;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = escapeHtml; // every user-supplied string goes through this before innerHTML
const ICONS = {
cup: '<path d="M5 9h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 10h2a3 3 0 0 1 0 6h-2M8 3c0 1.5-1 1.8-1 3M12 3c0 1.5-1 1.8-1 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
tea: '<path d="M4 10h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M17 11h1.5a2.8 2.8 0 0 1 0 5.6H17M7 4c1.5-1.5 3.5-1.5 5 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
glass: '<path d="M6 3h12l-1.6 17a2 2 0 0 1-2 1.8H9.6a2 2 0 0 1-2-1.8Z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 10h10M14 3l3-2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
plate: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
burger: '<path d="M4 10a8 6 0 0 1 16 0ZM3 14h18M4 18a8 4 0 0 0 16 0Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
cake: '<path d="M4 21h16M5 21v-7h14v7M5 14c2 2 4-1 7 0s5 1 7 0M12 10V7M12 4.5a1.3 1.3 0 1 0 .01 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
tap: '<path d="M9 11.5V6a1.8 1.8 0 0 1 3.6 0v4.5l4.8 1.2c1.6.4 2.6 1.9 2.4 3.5l-.5 3.2A5 5 0 0 1 14.4 22h-1A6 6 0 0 1 9 20.2L5.6 15a2 2 0 0 1 3.4-2Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M4 5a9 9 0 0 1 4-2.6M3 9a13 13 0 0 1 3-4.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15ZM10 21a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m9 12 2 2 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
card: '<rect x="3" y="6" width="18" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 10h18" stroke="currentColor" stroke-width="1.8"/>',
heart: '<path d="M12 20s-7-4.3-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.7-9 9-9 9Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.plate}</svg>`;
/* ---------- state ---------- */
const KEY = "tapino-state-v1";
function seed() {
return {
cafe: structuredClone(SAMPLE_CAFE),
categories: CATEGORIES.slice(1),
items: structuredClone(SAMPLE_ITEMS),
cart: [],
requests: [],
table: 5,
designer: { template: "tpl-black", name: "کافه تاپینو", slogan: "منوی هوشمند، فقط با یک تپ", from: 1, to: 6, link: "tapino.ir/cafe" },
stats: { taps: 1284, views: 3421, orders: 486 },
};
}
let state;
try { state = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { state = seed(); }
if (!Array.isArray(state.categories) || !state.categories.length) state.categories = CATEGORIES.slice(1);
const save = () => { if (!IS_REAL) localStorage.setItem(KEY, JSON.stringify(state)); };
function modeBanner() {
if (!IS_REAL) {
return `<div class="mode-banner demo" role="note">⚠ <b>حالت دمو:</b> دیتابیس واقعی وصل نیست؛ اطلاعات فقط روی همین دستگاه ذخیره می‌شود و پنل مدیر قفل ندارد. برای نسخه واقعی طبق <a href="#/guide">راهنما</a> Supabase را وصل کن.</div>`;
}
const session = db.getSession();
return `<div class="mode-banner real" role="note">🔒 <b>حالت واقعی:</b> ${session ? `وارد شده‌ای با <b dir="ltr">${esc(session.user?.email || "")}</b>؛ فقط کافه خودت را می‌بینی.` : "برای پنل مدیر باید وارد شوی؛ مشتری‌ها بدون ورود فقط منوی منتشرشده را می‌بینند."}</div>`;
}
async function persistItem(item) {
if (!IS_REAL || !state.cafe.id) return item;
const saved = await db.saveItem(item, state.cafe.id);
const i = state.items.findIndex((x) => x.id === item.id);
if (i >= 0) state.items[i] = saved;
if (saved.category && !state.categories.includes(saved.category)) state.categories.push(saved.category);
return saved;
}
let toastTimer;
function toast(msg) {
const el = $("#toast");
el.textContent = msg;
el.classList.add("show");
clearTimeout(toastTimer);
toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}
/* ---------- landing ---------- */
function landingView() {
return `
<section class="hero wrap">
<span class="tag">رایگان و متن‌باز • مخصوص کافه و رستوران ایران</span>
<h1>منوی هوشمند،<br/>فقط با <span class="gold">یک تپ</span></h1>
<p class="lead">مشتری گوشی را به کارت روی میز نزدیک می‌کند و منو همان لحظه باز می‌شود. بدون اسکن QR، بدون نصب برنامه، بدون ثبت‌نام. مدیر هم قیمت و موجودی را هر لحظه عوض می‌کند، بدون چاپ دوباره کارت.</p>
<div class="hero-cta hero-cta-big">
<a class="btn btn-gold btn-hero" href="#/admin">🔐 ورود مدیر / پنل مدیر</a>
<a class="btn btn-hero" href="#/menu?table=5">👀 مشاهده منوی نمونه</a>
</div>
<p class="muted">بدون نصب برنامه و بدون Node؛ همین حالا با یک کلیک وارد پنل شو یا منوی مشتری را ببین.</p>
<div class="mascot-row">
<img class="mascot" src="assets/tapino-mascot.svg" alt="آدمک تاپینو می‌گوید: منو می‌خوای برای کافه‌ت؟ بدون هیچ هزینه‌ای بسپارش به ما!" width="560" height="360" loading="lazy" />
</div>
<div class="quickstart" aria-label="شروع سریع در سه قدم">
<a class="quick-step" href="#/admin"><b>۱</b><span>وارد پنل مدیر شو</span></a>
<a class="quick-step" href="#/admin"><b>۲</b><span>منو را بساز و منتشر کن</span></a>
<a class="quick-step" href="#/guide"><b>۳</b><span>لینک را روی کارت NFC بنویس</span></a>
</div>
<div class="hero-cta">
<button class="btn btn-sm" id="copy-demo-link" type="button">📋 کپی لینک منوی نمونه</button>
<a class="btn btn-ghost btn-sm" href="#/designer">طراحی کارت میز</a>
</div>
<div class="pill-row">
<span class="pill"><b>بدون QR</b> و دوربین</span>
<span class="pill"><b>بدون اشتراک</b> ماهانه</span>
<span class="pill">قیمت <b>همیشه به‌روز</b></span>
<span class="pill">داده منو <b>مال خودت</b> است</span>
</div>
<img class="hero-banner" src="assets/tapino-github-banner.svg" alt="بنر تاپینو؛ منوی هوشمند فقط با یک تپ" width="1280" height="640" />
</section>
<section class="section wrap">
<h2>در سه قدم، روی میز کافه‌ات</h2>
<p class="lead">برای مدیر غیرفنی طراحی شده؛ راه‌اندازی اولیه کمتر از سه دقیقه طول می‌کشد.</p>
<div class="grid grid-3">
<div class="card"><div class="step-num">۱</div><h3>منو را بساز</h3><p class="muted">از منوی نمونه آماده شروع کن، قیمت‌ها را با تومان وارد کن و هر وقت تورم آمد، قیمت همه آیتم‌ها را گروهی و با یک کلیک به‌روز کن.</p></div>
<div class="card"><div class="step-num">۲</div><h3>کارت میز را طراحی کن</h3><p class="muted">قالب، رنگ و نام برندت را انتخاب کن، برای همه میزها یکجا خروجی چاپ بگیر و لینک منو را روی کارت NFC ثبت کن.</p></div>
<div class="card"><div class="step-num">۳</div><h3>مشتری تپ می‌کند</h3><p class="muted">گوشی نزدیک کارت می‌شود و منو باز است. گوشی بدون NFC هم با لینک کوتاه و کد میز روی همان کارت به منو می‌رسد.</p></div>
</div>
</section>
<section class="section wrap">
<h2>چرا تاپینو، نه QR؟</h2>
<div class="table-scroll"><table class="compare">
<tr><th></th><th>تاپینو</th><th>QR کد معمولی</th><th>منوی کاغذی</th></tr>
<tr><td>رسیدن مشتری به منو</td><td class="yes">یک تپ، بدون دوربین</td><td>باز کردن دوربین و اسکن</td><td>منتظر گارسون</td></tr>
<tr><td>در نور کم کافه</td><td class="yes">بدون مشکل</td><td class="no">اسکن سخت می‌شود</td><td class="yes">خوانا</td></tr>
<tr><td>تغییر قیمت با تورم</td><td class="yes">لحظه‌ای، بدون چاپ</td><td class="yes">لحظه‌ای</td><td class="no">چاپ دوباره</td></tr>
<tr><td>هزینه اشتراک</td><td class="yes">رایگان و متن‌باز</td><td>معمولاً اشتراکی</td><td>هزینه چاپ مداوم</td></tr>
<tr><td>مالکیت داده منو</td><td class="yes">خود مدیر، با خروجی کامل</td><td>وابسته به شرکت</td><td class="yes">خود مدیر</td></tr>
<tr><td>ظاهر روی میز</td><td class="yes">کارت شیک هماهنگ با برند</td><td>برچسب فنی</td><td>منوی کهنه و لک‌دار</td></tr>
</table></div>
<p class="muted">صادقانه بگوییم: NFC روی همه گوشی‌ها نیست. برای همین روی هر کارت تاپینو لینک کوتاه و کد میز هم چاپ می‌شود و چند منوی چاپی ساده برای مشتری بدون گوشی کنار صندوق می‌ماند.</p>
</section>
<section class="section wrap">
<h2>برای دردهای واقعی مدیر ایرانی</h2>
<div class="grid grid-3">
<div class="card"><div class="icon">${icon("bolt")}</div><h3>تورم؟ قیمت گروهی عوض کن</h3><p class="muted">همه قیمت‌ها را درصدی یا مبلغی بالا ببر و خودکار گرد کن؛ تاریخچه تغییرات هم نگه داشته می‌شود.</p></div>
<div class="card"><div class="icon">${icon("bell")}</div><h3>«تمام شد» همان لحظه</h3><p class="muted">آیتم تمام‌شده با یک کلیک از منوی مشتری غیرفعال می‌شود تا سفارش اشتباه و دلخوری پیش نیاید.</p></div>
<div class="card"><div class="icon">${icon("chart")}</div><h3>مهندسی منو</h3><p class="muted">ببین کدام آیتم ستاره است، کدام پرفروشِ کم‌سود و کدام را باید حذف یا بهتر معرفی کنی.</p></div>
<div class="card"><div class="icon">${icon("card")}</div><h3>کارت، بخشی از دکور</h3><p class="muted">قالب‌های مشکی‌طلایی، سفید مینیمال و رنگی؛ خروجی چاپ دسته‌ای برای همه میزها.</p></div>
<div class="card"><div class="icon">${icon("shield")}</div><h3>ضد کارت جعلی</h3><p class="muted">دامنه و کد بررسی روی کارت چاپ می‌شود و کارت بعد از ثبت لینک قفل می‌شود.</p></div>
<div class="card"><div class="icon">${icon("heart")}</div><h3>مشتری مسن هم راحت است</h3><p class="muted">متن بزرگ، دکمه‌های درشت و قیمت واضح؛ بدون نیاز به دوربین و اسکن.</p></div>
</div>
</section>
<section class="section wrap">
<h2>سؤال‌های مدیرها</h2>
<details class="faq"><summary>واقعاً رایگان است؟</summary><p class="muted">بله. هسته تاپینو متن‌باز با مجوز MIT است و امکانات اصلی پشت اشتراک قفل نمی‌شوند. درآمد آینده فقط از خدمات اختیاری مثل کارت آماده، طراحی اختصاصی و راه‌اندازی است.</p></details>
<details class="faq"><summary>اگر گوشی مشتری NFC نداشته باشد چه؟</summary><p class="muted">روی همان کارت، لینک کوتاه و کد میز چاپ شده است. مشتری در چند ثانیه با مرورگر به منو می‌رسد.</p></details>
<details class="faq"><summary>قیمت‌ها را عوض کنم، کارت دوباره چاپ می‌شود؟</summary><p class="muted">نه. کارت فقط لینک منو را نگه می‌دارد؛ منو هر لحظه از پنل مدیر به‌روز می‌شود.</p></details>
<details class="faq"><summary>داده منو دست کیست؟</summary><p class="muted">دست خودت. هر وقت خواستی خروجی کامل JSON بگیر و به هر سیستمی منتقل کن.</p></details>
<div class="hero-cta"><a class="btn btn-gold" href="#/menu?table=5">همین حالا دمو را ببین</a><a class="btn" href="#/guide">راهنمای NFC و چاپ</a></div>
</section>`;
}
function bindLanding() {
const btn = $("#copy-demo-link");
if (!btn) return;
btn.onclick = async () => {
const url = `${location.origin}${location.pathname}#/menu?table=5`;
try { await navigator.clipboard.writeText(url); toast("لینک منوی نمونه کپی شد"); }
catch { toast(url); }
};
}
/* ---------- customer menu ---------- */
const menuUI = { query: "", category: "همه", tag: null, sort: "popular", onlyAvailable: false };
function cartCount() { return state.cart.reduce((s, l) => s + l.qty, 0); }
function addToCart(id, qty = 1, addons = []) {
const key = id + "|" + addons.map((a) => a.id).sort().join(",");
const line = state.cart.find((l) => l.key === key);
if (line) line.qty += qty;
else state.cart.push({ key, id, qty, addons });
state.cart = state.cart.filter((l) => l.qty > 0);
save();
}
function menuView(params) {
if (params.get("table")) state.table = Number(params.get("table")) || state.table;
const cafe = state.cafe;
const open = isOpenNow(cafe.hours);
return `
<section class="wrap menu-head">
<span class="tag">میز ${faNum(state.table)}</span>
<h1 style="font-size:clamp(28px,5vw,42px)">${esc(cafe.name)}</h1>
<p class="muted">${esc(cafe.type)} • ${esc(cafe.city)} • ${esc(cafe.address)}</p>
<p>${open ? '<span class="tag green">باز است</span>' : '<span class="tag red">الان بسته است</span>'}
<span class="muted">ساعت کاری ${faNum(cafe.hours.open)} تا ${faNum(cafe.hours.close)}</span></p>
<p class="muted">${esc(cafe.orderNote)}</p>
<div class="toolbar">
<button class="btn btn-sm" id="wifi-btn">کپی رمز وای‌فای</button>
<button class="btn btn-sm" id="share-btn">اشتراک‌گذاری منو</button>
<button class="btn btn-sm" id="large-btn">متن بزرگ</button>
<button class="btn btn-sm" id="theme-btn">روشن / تیره</button>
<span class="muted">اینستاگرام: <b dir="ltr">@${esc(cafe.instagram)}</b></span>
</div>
</section>
<div class="menu-tools"><div class="wrap">
<div class="toolbar">
<div class="grow"><input id="search" type="search" placeholder="جست‌وجو در منو… مثلاً لاته" value="${esc(menuUI.query)}" aria-label="جست‌وجو در منو" /></div>
<select id="sort" style="width:auto" aria-label="مرتب‌سازی">
<option value="popular" ${menuUI.sort === "popular" ? "selected" : ""}>محبوب‌ترین</option>
<option value="price-asc" ${menuUI.sort === "price-asc" ? "selected" : ""}>ارزان‌ترین</option>
<option value="price-desc" ${menuUI.sort === "price-desc" ? "selected" : ""}>گران‌ترین</option>
<option value="name" ${menuUI.sort === "name" ? "selected" : ""}>نام</option>
</select>
<label class="checkrow" style="margin:0"><input type="checkbox" id="only-av" ${menuUI.onlyAvailable ? "checked" : ""}/> فقط موجودها</label>
</div>
<div class="chips" id="cat-chips">${["همه", ...state.categories].map((c) => `<button class="chip ${menuUI.category === c ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>
<div class="chips" id="tag-chips">${["پرفروش", "پیشنهاد سرآشپز", "گیاهی", "تند", "جدید"].map((t) => `<button class="chip ${menuUI.tag === t ? "active" : ""}" data-tag="${esc(t)}">${esc(t)}</button>`).join("")}</div>
</div></div>
<section class="wrap"><div class="items" id="items"></div></section>
<button class="cart-bar" id="cart-bar" style="display:none"></button>
<div class="drawer" id="cart-drawer"><div class="drawer-panel" id="cart-panel"></div></div>
<div class="modal" id="item-modal"><div class="modal-panel" id="item-panel"></div></div>`;
}
function renderItems() {
const items = filterItems(state.items, menuUI);
const box = $("#items");
if (!box) return;
if (!items.length) { box.innerHTML = `<div class="empty">چیزی پیدا نشد؛ جست‌وجو یا فیلتر را عوض کن.</div>`; return; }
box.innerHTML = items.map((item) => {
const inCart = state.cart.filter((l) => l.id === item.id).reduce((s, l) => s + l.qty, 0);
return `<article class="item ${item.available ? "" : "soldout"}">
<div class="thumb" style="background:linear-gradient(140deg,hsl(${clampNumber(item.hue, 0, 360, 35)} 65% 32%),hsl(${(clampNumber(item.hue, 0, 360, 35) + 40) % 360} 70% 18%))">${icon(item.icon)}</div>
<div class="item-body">
<h3>${esc(item.name)} ${item.available ? "" : '<span class="tag red">تمام شد</span>'}</h3>
<div>${(item.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join(" ")}</div>
<p class="muted">${esc(item.desc)}</p>
<p class="muted" style="font-size:.88rem">آماده‌سازی حدود ${faNum(item.prepMin)} دقیقه${item.kcal ? ` • ${faNum(item.kcal)} کالری` : ""}</p>
<div class="item-foot">
<span class="price">${formatPrice(item.price)}</span>
${item.available ? `<span class="qty">
<button data-dec="${esc(item.id)}" aria-label="کم کردن">−</button><b>${faNum(inCart)}</b>
<button data-inc="${esc(item.id)}" aria-label="اضافه کردن">+</button></span>
<button class="btn btn-sm btn-ghost" data-detail="${esc(item.id)}">جزئیات</button>` : ""}
</div>
</div></article>`;
}).join("");
$$("[data-inc]", box).forEach((b) => b.onclick = () => { addToCart(b.dataset.inc, 1); renderItems(); renderCartBar(); });
$$("[data-dec]", box).forEach((b) => b.onclick = () => {
const line = state.cart.find((l) => l.id === b.dataset.dec && !(l.addons || []).length) || state.cart.find((l) => l.id === b.dataset.dec);
if (line) { line.qty -= 1; state.cart = state.cart.filter((l) => l.qty > 0); save(); }
renderItems(); renderCartBar();
});
$$("[data-detail]", box).forEach((b) => b.onclick = () => openDetail(b.dataset.detail));
}
function renderCartBar() {
const bar = $("#cart-bar");
if (!bar) return;
const t = cartTotals(state.cart, state.items, state.cafe);
bar.style.display = t.count ? "flex" : "none";
bar.innerHTML = `<span>لیست انتخاب (${faNum(t.count)})</span><span>${formatPrice(t.total)}</span>`;
bar.onclick = openCart;
}
function openDetail(id) {
const item = state.items.find((i) => i.id === id);
if (!item) return;
const panel = $("#item-panel");
panel.innerHTML = `
<div class="thumb" style="border-radius:16px;background:linear-gradient(140deg,hsl(${clampNumber(item.hue, 0, 360, 35)} 65% 32%),hsl(${(clampNumber(item.hue, 0, 360, 35) + 40) % 360} 70% 18%))">${icon(item.icon)}</div>
<h2>${esc(item.name)}</h2>
<p>${esc(item.desc)}</p>
<p class="muted">ترکیبات: ${esc((item.ingredients || []).join("، "))}</p>
${item.allergens?.length ? `<p class="muted">حساسیت‌زا: ${esc(item.allergens.join("، "))}</p>` : ""}
<p class="muted">زمان آماده‌سازی حدود ${faNum(item.prepMin)} دقیقه${item.kcal ? ` • ${faNum(item.kcal)} کالری` : ""}</p>
<h3>افزودنی اختیاری</h3>
${ADDONS.map((a) => `<label class="checkrow"><input type="checkbox" class="addon" value="${a.id}"/> ${esc(a.name)} <span class="muted">+${formatPrice(a.price)}</span></label>`).join("")}
<div class="toolbar" style="justify-content:space-between;margin-top:14px">
<span class="price">${formatPrice(item.price)}</span>
<span class="qty"><button id="d-dec">−</button><b id="d-qty">۱</b><button id="d-inc">+</button></span>
</div>
<button class="btn btn-gold btn-block" id="d-add" style="margin-top:16px">افزودن به لیست انتخاب</button>
<button class="btn btn-ghost btn-block" id="d-close">بستن</button>`;
let qty = 1;
const q = $("#d-qty", panel);
$("#d-inc", panel).onclick = () => { qty++; q.textContent = faNum(qty); };
$("#d-dec", panel).onclick = () => { qty = Math.max(1, qty - 1); q.textContent = faNum(qty); };
$("#d-close", panel).onclick = () => $("#item-modal").classList.remove("open");
$("#d-add", panel).onclick = () => {
const addons = $$(".addon:checked", panel).map((c) => ADDONS.find((a) => a.id === c.value));
addToCart(id, qty, addons);
$("#item-modal").classList.remove("open");
renderItems(); renderCartBar();
toast("به لیست انتخاب اضافه شد");
};
$("#item-modal").classList.add("open");
}
function openCart() {
const t = cartTotals(state.cart, state.items, state.cafe);
const byId = new Map(state.items.map((i) => [i.id, i]));
const panel = $("#cart-panel");
panel.innerHTML = `
<h2>لیست انتخاب میز ${faNum(state.table)}</h2>
${state.cart.length ? state.cart.map((l) => {
const item = byId.get(l.id);
const addons = (l.addons || []).map((a) => a.name).join("، ");
return `<div class="line-row"><span>${esc(item.name)} × ${faNum(l.qty)}${addons ? `<br/><small class="muted">${esc(addons)}</small>` : ""}</span>
<span>${formatPrice((item.price + (l.addons || []).reduce((s, a) => s + a.price, 0)) * l.qty)}
<button class="btn btn-sm btn-ghost" data-remove="${esc(l.key)}">حذف</button></span></div>`;
}).join("") : '<p class="muted">هنوز چیزی انتخاب نکرده‌ای.</p>'}
<div class="line-row"><span>جمع اقلام</span><span>${formatPrice(t.subtotal)}</span></div>
<div class="line-row"><span>حق سرویس (${faNum(state.cafe.serviceRate * 100)}٪)</span><span>${formatPrice(t.service)}</span></div>
<div class="line-row"><span>مالیات بر ارزش افزوده (${faNum(state.cafe.taxRate * 100)}٪)</span><span>${formatPrice(t.tax)}</span></div>
<div class="line-row total-row"><span>مبلغ نهایی</span><span>${formatPrice(t.total)}</span></div>
<div class="field" style="margin-top:14px"><label>تقسیم صورت‌حساب بین چند نفر؟</label>
<div class="toolbar"><input id="split-n" type="number" min="1" value="2" style="width:110px"/>
<span id="split-out" class="muted"></span></div></div>
<div class="grid grid-2" style="margin-top:10px">
<button class="btn" id="call-waiter">صدا زدن گارسون</button>
<button class="btn" id="call-bill">درخواست صورت‌حساب</button>
</div>
<button class="btn btn-gold btn-block" id="submit-order" style="margin-top:12px" ${state.cart.length ? "" : "disabled"}>ثبت درخواست سفارش برای میز ${faNum(state.table)}</button>
<p class="muted">پرداخت با کارت‌خوان سر میز انجام می‌شود؛ مبلغ نهایی همین عددی است که می‌بینی.</p>
<button class="btn btn-ghost btn-block" id="cart-close">بستن</button>`;
const updSplit = () => { $("#split-out", panel).textContent = `سهم هر نفر حدود ${formatPrice(splitBill(t.total, Number($("#split-n", panel).value)))}`; };
$("#split-n", panel).oninput = updSplit; updSplit();
$$("[data-remove]", panel).forEach((b) => b.onclick = () => {
state.cart = state.cart.filter((l) => l.key !== b.dataset.remove); save();
renderItems(); renderCartBar(); openCart();
});
const request = async (type, msg) => {
if (IS_REAL && publicCafeId) {
try {
await db.createTableRequest({
cafeId: publicCafeId, table: state.table, type, total: t.total,
items: state.cart.map((l) => ({ id: l.id, qty: l.qty, addons: (l.addons || []).map((a) => a.id) })),
});
toast(msg);
} catch (err) { toast(err.message); }
return;
}
state.requests.unshift({ type, table: state.table, at: new Date().toISOString(), total: t.total });
save(); toast(msg);
};
$("#call-waiter", panel).onclick = () => request("waiter", "گارسون صدا زده شد؛ چند لحظه صبر کن");
$("#call-bill", panel).onclick = () => request("bill", "درخواست صورت‌حساب ثبت شد");
$("#submit-order", panel).onclick = () => {
request("order", "درخواست سفارش ثبت شد؛ گارسون برای تأیید می‌آید");
state.cart = []; save(); renderItems(); renderCartBar();
$("#cart-drawer").classList.remove("open");
};
$("#cart-close", panel).onclick = () => $("#cart-drawer").classList.remove("open");
$("#cart-drawer").classList.add("open");
}
function bindMenu() {
renderItems(); renderCartBar();
$("#search").oninput = (e) => { menuUI.query = e.target.value; renderItems(); };
$("#sort").onchange = (e) => { menuUI.sort = e.target.value; renderItems(); };
$("#only-av").onchange = (e) => { menuUI.onlyAvailable = e.target.checked; renderItems(); };
$$("#cat-chips .chip").forEach((c) => c.onclick = () => { menuUI.category = c.dataset.cat; $$("#cat-chips .chip").forEach((x) => x.classList.toggle("active", x === c)); renderItems(); });
$$("#tag-chips .chip").forEach((c) => c.onclick = () => {
menuUI.tag = menuUI.tag === c.dataset.tag ? null : c.dataset.tag;
$$("#tag-chips .chip").forEach((x) => x.classList.toggle("active", x.dataset.tag === menuUI.tag));
renderItems();
});
$("#wifi-btn").onclick = async () => { try { await navigator.clipboard.writeText(state.cafe.wifi); toast("رمز وای‌فای کپی شد"); } catch { toast(`رمز وای‌فای: ${state.cafe.wifi}`); } };
$("#share-btn").onclick = async () => {
const url = location.href;
try { if (navigator.share) await navigator.share({ title: state.cafe.name, url }); else { await navigator.clipboard.writeText(url); toast("لینک منو کپی شد"); } }
catch { /* user cancelled */ }
};
$("#large-btn").onclick = () => document.body.classList.toggle("large-text");
$("#theme-btn").onclick = () => document.body.classList.toggle("light");
$("#cart-drawer").onclick = (e) => { if (e.target.id === "cart-drawer") e.target.classList.remove("open"); };
$("#item-modal").onclick = (e) => { if (e.target.id === "item-modal") e.target.classList.remove("open"); };
}
/* ---------- admin ---------- */
function adminView() {
const eng = menuEngineering(state.items);
const kindFa = { star: "⭐ ستاره", plowhorse: "پرفروش کم‌سود", puzzle: "پرسود کم‌فروش", dog: "ضعیف" };
return `
<section class="wrap section" style="padding-top:34px">
<span class="tag">${IS_REAL ? "پنل خصوصی مدیر" : "دموی پنل مدیر"}</span>
<h1 style="font-size:clamp(28px,5vw,42px)">پنل مدیر ${esc(state.cafe.name)}</h1>
<p class="lead">${IS_REAL
? "این پنل فقط مال توست: کافه، منو، قیمت‌ها، هزینه‌های مواد و درخواست‌های میزت را هیچ مدیر یا مشتری دیگری نمی‌بیند. تغییرها در دیتابیس خصوصی ذخیره می‌شوند."
: "همه تغییرها همین‌جا ذخیره می‌شوند و بلافاصله در منوی مشتری دیده می‌شوند. داده‌ها فقط روی همین دستگاه‌اند؛ هر وقت خواستی خروجی بگیر."}</p>
${IS_REAL ? `<div class="card" style="margin-bottom:22px">
<div class="toolbar" style="justify-content:space-between">
<span class="tag ${state.cafe.isPublished ? "green" : "red"}" id="publish-status">${state.cafe.isPublished ? "✅ منو منتشر شده؛ مشتری‌ها می‌بینندش" : "⏸ منو منتشر نشده؛ مشتری‌ها نمی‌بینندش"}</span>
<label class="checkrow" style="margin:0"><input type="checkbox" id="cafe-published" ${state.cafe.isPublished ? "checked" : ""}/> انتشار منو برای مشتری</label>
<button class="btn btn-sm btn-ghost" id="logout-btn">خروج از حساب</button>
</div>
<p class="muted">لینک منوی مشتری (همین را روی کارت NFC بنویس):</p>
<div class="toolbar">
<input id="customer-link" readonly dir="ltr" style="text-align:left" value="${esc(customerMenuUrl(location.origin, location.pathname, state.cafe.slug, 5))}"/>
<button class="btn btn-gold" id="copy-link-btn">کپی لینک</button>
</div>
${state.items.length === 0 ? `<p class="muted">هنوز آیتمی نداری؛ از منوی نمونه شروع کن و بعد قیمت‌ها را مال خودت کن.</p>
<button class="btn btn-gold" id="seed-btn">ساختن منوی نمونه در کافه من</button>` : ""}
</div>` : ""}
<div class="stats">
<div class="stat"><b>${faNum(state.stats.taps)}</b>لمس کارت (نمونه)</div>
<div class="stat"><b>${faNum(state.stats.views)}</b>بازدید منو (نمونه)</div>
<div class="stat"><b>${faNum(state.stats.orders)}</b>سفارش ثبت‌شده (نمونه)</div>
<div class="stat"><b>${faNum(state.items.filter((i) => i.available).length)} از ${faNum(state.items.length)}</b>آیتم موجود</div>
</div>
<div class="card" style="margin-bottom:22px">
<h2>تغییر گروهی قیمت‌ها</h2>
<p class="muted">برای وقتی مواد اولیه گران شده؛ قیمت‌ها خودکار گرد می‌شوند.</p>
<div class="toolbar">
<select id="bulk-mode" style="width:auto"><option value="percent">درصدی</option><option value="fixed">مبلغ ثابت (تومان)</option></select>
<input id="bulk-value" type="number" value="10" style="width:130px" aria-label="مقدار تغییر"/>
<select id="bulk-cat" style="width:auto"><option value="">همه دسته‌ها</option>${state.categories.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
<select id="bulk-round" style="width:auto"><option value="1000">گرد به هزار تومان</option><option value="5000">گرد به پنج هزار</option><option value="10000">گرد به ده هزار</option><option value="1">بدون گرد کردن</option></select>
<button class="btn btn-gold" id="bulk-apply">اعمال روی قیمت‌ها</button>
</div>
</div>
<h2>آیتم‌های منو</h2>
<div class="table-scroll"><table class="admin-table">
<thead><tr><th>نام</th><th>دسته</th><th>قیمت (تومان)</th><th>هزینه مواد</th><th>موجود</th><th></th></tr></thead>
<tbody>${state.items.map((i) => `<tr>
<td><input data-edit="name" data-id="${esc(i.id)}" value="${esc(i.name)}"/></td>
<td>${esc(i.category)}</td>
<td><input data-edit="price" data-id="${esc(i.id)}" type="number" min="0" value="${clampNumber(i.price, 0, 100000000)}" style="width:130px"/></td>
<td><input data-edit="cost" data-id="${esc(i.id)}" type="number" min="0" value="${clampNumber(i.cost, 0, 100000000)}" style="width:120px"/></td>
<td><label class="switch"><input type="checkbox" data-avail="${esc(i.id)}" ${i.available ? "checked" : ""}/><span></span></label></td>
<td><button class="btn btn-sm btn-ghost" data-del="${esc(i.id)}">حذف</button></td>
</tr>`).join("")}</tbody>
</table></div>
<div class="grid grid-2" style="margin-top:22px">
<form class="card" id="add-form">
<h2>افزودن آیتم جدید</h2>
<div class="field"><label>نام</label><input name="name" required placeholder="مثلاً موکا"/></div>
<div class="field"><label>دسته</label><select name="category">${state.categories.map((c) => `<option>${esc(c)}</option>`).join("")}</select></div>
<div class="field"><label>توضیح کوتاه</label><input name="desc" placeholder="یک جمله حسی و صادقانه"/></div>
<div class="toolbar">
<div class="grow field"><label>قیمت (تومان)</label><input name="price" type="number" min="1" required/></div>
<div class="grow field"><label>هزینه مواد (تومان)</label><input name="cost" type="number" min="0" value="0"/></div>
</div>
<button class="btn btn-gold btn-block">افزودن به منو</button>
</form>
<div class="card">
<h2>مهندسی منو</h2>
<p class="muted">بر اساس حاشیه سود و محبوبیت؛ فقط برای چشم مدیر.</p>
${eng.map((e) => `<div class="line-row"><span><b class="kind-${e.kind}">${kindFa[e.kind]}</b> ${esc(e.name)}<br/><small class="muted">${esc(e.advice)}</small></span><span class="muted">حاشیه ${faNum(Math.round(e.margin * 100))}٪</span></div>`).join("")}
</div>
</div>
<div class="grid grid-2" style="margin-top:22px">
<div class="card">
<h2>درخواست‌های میز</h2>
${state.requests.length ? state.requests.slice(0, 10).map((r) => `<div class="line-row"><span>${r.type === "waiter" ? "صدا زدن گارسون" : r.type === "bill" ? "درخواست صورت‌حساب" : "سفارش"} — میز ${faNum(r.table)}${r.status === "done" ? ' <span class="tag green">انجام شد</span>' : ""}</span><span class="muted">${new Date(r.at).toLocaleTimeString("fa-IR")}${IS_REAL && r.id && r.status !== "done" ? ` <button class="btn btn-sm btn-ghost" data-req-done="${esc(r.id)}">انجام شد</button>` : ""}</span></div>`).join("") : '<p class="muted">هنوز درخواستی ثبت نشده؛ از منوی مشتری امتحان کن.</p>'}
</div>
<div class="card">
<h2>داده و پشتیبان</h2>
<p class="muted">منو مال توست؛ خروجی بگیر، منتقل کن یا به حالت نمونه برگرد.</p>
<div class="toolbar">
<button class="btn" id="export-btn">خروجی JSON</button>
<label class="btn" style="margin:0">وارد کردن JSON<input type="file" id="import-file" accept="application/json" hidden/></label>
<button class="btn btn-ghost" id="reset-btn">بازنشانی دمو</button>
</div>
<div class="field" style="margin-top:16px"><label>نام کافه</label><input id="cafe-name" value="${esc(state.cafe.name)}"/></div>
<div class="field"><label>رمز وای‌فای</label><input id="cafe-wifi" value="${esc(state.cafe.wifi)}"/></div>
<button class="btn btn-gold" id="cafe-save">ذخیره مشخصات</button>
</div>
</div>
</section>`;
}
function bindAdmin() {
$$("[data-edit]").forEach((input) => input.onchange = async () => {
const item = state.items.find((i) => i.id === input.dataset.id);
const field = input.dataset.edit;
item[field] = field === "name" ? input.value : Math.max(0, Number(input.value) || 0);
save();
try { await persistItem(item); toast(IS_REAL ? "در دیتابیس خصوصی ذخیره شد" : "ذخیره شد و در منوی مشتری اعمال شد"); }
catch (err) { toast(err.message); }
});
$$("[data-avail]").forEach((c) => c.onchange = async () => {
const item = state.items.find((i) => i.id === c.dataset.avail);
item.available = c.checked; save();
try { await persistItem(item); } catch (err) { toast(err.message); return; }
toast(c.checked ? `«${item.name}» موجود شد` : `«${item.name}» تمام‌شده علامت خورد`);
});
$$("[data-del]").forEach((b) => b.onclick = async () => {
try { if (IS_REAL) await db.deleteItem(b.dataset.del); }
catch (err) { toast(err.message); return; }
state.items = state.items.filter((i) => i.id !== b.dataset.del); save(); route();
});
$("#bulk-apply").onclick = async () => {
state.items = bulkPriceChange(state.items, {
mode: $("#bulk-mode").value,
value: Number($("#bulk-value").value) || 0,
roundStep: Number($("#bulk-round").value),
category: $("#bulk-cat").value || null,
});
save();
try { if (IS_REAL) { for (const item of state.items) await persistItem(item); } }
catch (err) { toast(err.message); return; }
toast("قیمت‌ها به‌روز شدند"); route();
};
$("#add-form").onsubmit = async (e) => {
e.preventDefault();
const f = new FormData(e.target);
const item = {
id: "item-" + Date.now(), name: f.get("name"), category: f.get("category"),
desc: f.get("desc") || "", price: Number(f.get("price")), cost: Number(f.get("cost")) || 0,
popularity: 50, available: true, tags: ["جدید"], ingredients: [], allergens: [], prepMin: 5, kcal: 0, hue: 35, icon: "plate",
};
const errors = validateItem(item);
if (errors.length) { toast(errors[0]); return; }
state.items.unshift(item); save();
try { await persistItem(item); } catch (err) { toast(err.message); return; }
toast("آیتم جدید به منو اضافه شد"); route();
};
$("#export-btn").onclick = () => {
const blob = new Blob([JSON.stringify({ cafe: state.cafe, items: state.items }, null, 2)], { type: "application/json" });
const a = document.createElement("a");
a.href = URL.createObjectURL(blob); a.download = "tapino-menu.json"; a.click();
URL.revokeObjectURL(a.href);
};
$("#import-file").onchange = async (e) => {
try {
const data = JSON.parse(await e.target.files[0].text());
const items = sanitizeItems(data.items);
if (!items.length) { toast("در فایل آیتم معتبری پیدا نشد"); return; }
state.items = items;
state.categories = [...new Set(items.map((i) => i.category))];
if (data.cafe && typeof data.cafe === "object") {
const c = data.cafe;
state.cafe = { ...state.cafe,
name: String(c.name || state.cafe.name).slice(0, 80),
wifi: String(c.wifi || state.cafe.wifi).slice(0, 64) };
}
save(); toast("منو وارد شد"); route();
} catch { toast("فایل معتبر نیست"); }
};
$("#reset-btn").onclick = () => { state = seed(); save(); toast("دمو بازنشانی شد"); route(); };
$("#cafe-save").onclick = async () => {
state.cafe.name = $("#cafe-name").value.trim() || state.cafe.name;
state.cafe.wifi = $("#cafe-wifi").value.trim();
save();
try { if (IS_REAL) state.cafe = await db.saveCafe(state.cafe); toast("مشخصات کافه ذخیره شد"); }
catch (err) { toast(err.message); }
};
if (IS_REAL) {
$("#logout-btn").onclick = async () => { await db.signOut(); adminCafeLoaded = false; location.hash = "#/login"; route(); };
$("#copy-link-btn").onclick = async () => {
try { await navigator.clipboard.writeText($("#customer-link").value); toast("لینک منوی مشتری کپی شد"); }
catch { $("#customer-link").select(); toast("لینک را دستی کپی کن"); }
};
$("#cafe-published").onchange = async (e) => {
state.cafe.isPublished = e.target.checked;
try {
state.cafe = await db.saveCafe(state.cafe);
toast(state.cafe.isPublished ? "منو منتشر شد؛ مشتری‌ها حالا می‌بینندش" : "منو از انتشار خارج شد؛ مشتری‌ها دیگر نمی‌بینندش");
route();
} catch (err) { toast(err.message); }
};
const seedBtn = $("#seed-btn");
if (seedBtn) seedBtn.onclick = async () => {
seedBtn.disabled = true;
try {
for (const sample of SAMPLE_ITEMS) {
const saved = await db.saveItem({ ...structuredClone(sample), id: "new" }, state.cafe.id);
state.items.push(saved);
if (!state.categories.includes(saved.category)) state.categories.push(saved.category);
}
toast("منوی نمونه ساخته شد؛ حالا قیمت‌ها را مال خودت کن");
route();
} catch (err) { toast(err.message); seedBtn.disabled = false; }
};
$$("[data-req-done]").forEach((b) => b.onclick = async () => {
try { await db.markRequestDone(b.dataset.reqDone); const r = state.requests.find((x) => x.id === b.dataset.reqDone); if (r) r.status = "done"; route(); }
catch (err) { toast(err.message); }
});
}
}
/* ---------- card designer ---------- */
const TEMPLATES = [
{ id: "tpl-black", name: "مشکی طلایی", bg: "#141417", fg: "#f5f2ea", accent: "#f5a623" },
{ id: "tpl-white", name: "سفید مینیمال", bg: "#ffffff", fg: "#1c1a15", accent: "#b97a08" },
{ id: "tpl-navy", name: "سرمه‌ای فیروزه‌ای", bg: "#0e1d3d", fg: "#eef4ff", accent: "#37d5e8" },
{ id: "tpl-wine", name: "زرشکی لوکس", bg: "#330a16", fg: "#ffeef2", accent: "#ffb3c2" },
];
function designerView() {
const d = state.designer;
return `
<section class="wrap section" style="padding-top:34px">
<span class="tag">طراح کارت میز</span>
<h1 style="font-size:clamp(28px,5vw,42px)">کارتت را با سلیقه خودت بساز</h1>
<p class="lead">قالب و متن را انتخاب کن، برای همه میزها یکجا خروجی چاپ بگیر. دامنه و کد میز روی کارت چاپ می‌شود تا مشتری به کارت اعتماد کند.</p>
<div class="designer-grid">
<div class="card no-print">
<div class="field"><label>قالب</label>
<div class="swatches">${TEMPLATES.map((t) => `<button class="swatch ${d.template === t.id ? "active" : ""}" data-tpl="${t.id}" title="${t.name}" style="background:linear-gradient(140deg,${t.bg} 55%,${t.accent})" aria-label="${t.name}"></button>`).join("")}</div>
<p class="muted" id="tpl-name">${TEMPLATES.find((t) => t.id === d.template)?.name || ""}</p></div>
<div class="field"><label>نام کافه یا رستوران</label><input id="d-name" value="${esc(d.name)}"/></div>
<div class="field"><label>شعار روی کارت</label><input id="d-slogan" value="${esc(d.slogan)}"/></div>
<div class="field"><label>لینک کوتاه منو</label><input id="d-link" value="${esc(d.link)}" dir="ltr" style="text-align:left"/></div>
<div class="toolbar">
<div class="grow field"><label>از میز</label><input id="d-from" type="number" min="1" value="${clampNumber(d.from, 1, 999, 1)}"/></div>
<div class="grow field"><label>تا میز</label><input id="d-to" type="number" min="1" value="${clampNumber(d.to, 1, 999, 6)}"/></div>
</div>
<button class="btn btn-gold btn-block" id="print-btn">چاپ / ذخیره PDF کارت‌ها</button>
<button class="btn btn-block" id="svg-btn" style="margin-top:10px">دانلود کارت نمونه (SVG)</button>
<hr style="border-color:var(--line);margin:20px 0"/>
<h3>برآورد هزینه راه‌اندازی</h3>
<div class="toolbar">
<div class="grow field"><label>تعداد کارت</label><input id="cost-n" type="number" value="15" min="1"/></div>
<div class="grow field"><label>قیمت هر کارت NFC (تومان)</label><input id="cost-card" type="number" value="180000" min="0"/></div>
<div class="grow field"><label>چاپ و استند هر عدد</label><input id="cost-print" type="number" value="90000" min="0"/></div>
</div>
<p id="cost-out" class="gold" style="font-weight:900"></p>
<p class="muted">عددها تقریبی و قابل تغییرند؛ قبل از خرید از چاپخانه و فروشنده کارت استعلام بگیر. جنس مات ضدآب و ضدخش برای میز کافه بهتر است.</p>
</div>
<div><div class="cards-preview" id="cards-preview"></div></div>
</div>
</section>`;
}
function renderCards() {
const d = state.designer;
const from = Math.max(1, Number(d.from) || 1);
const to = Math.min(from + 59, Math.max(from, Number(d.to) || from));
$("#cards-preview").innerHTML = Array.from({ length: to - from + 1 }, (_, i) => from + i).map((table) => `
<div class="table-card ${d.template}">
<div class="tc-name">${esc(d.name)}</div>
<div class="tap-zone">${icon("tap")}</div>
<b>گوشی را اینجا نزدیک کن</b>
<span>${esc(d.slogan)}</span>
<span class="tc-link">${esc(d.link)}/${table}</span>
<span class="muted" style="color:inherit;opacity:.75;font-size:.85rem">کد بررسی: ${esc(shortCode(state.cafe.slug, table))}</span>
<div class="tc-table">میز ${faNum(table)}</div>
</div>`).join("");
}
function bindDesigner() {
renderCards();
const upd = () => { save(); renderCards(); };
$$("[data-tpl]").forEach((b) => b.onclick = () => {
state.designer.template = b.dataset.tpl;
$$("[data-tpl]").forEach((x) => x.classList.toggle("active", x === b));
$("#tpl-name").textContent = TEMPLATES.find((t) => t.id === b.dataset.tpl).name;
upd();
});
$("#d-name").oninput = (e) => { state.designer.name = e.target.value; upd(); };
$("#d-slogan").oninput = (e) => { state.designer.slogan = e.target.value; upd(); };
$("#d-link").oninput = (e) => { state.designer.link = e.target.value; upd(); };
$("#d-from").oninput = (e) => { state.designer.from = Number(e.target.value); upd(); };
$("#d-to").oninput = (e) => { state.designer.to = Number(e.target.value); upd(); };
$("#print-btn").onclick = () => window.print();
$("#svg-btn").onclick = () => {
const d = state.designer;
const t = TEMPLATES.find((x) => x.id === d.template) || TEMPLATES[0];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="700" viewBox="0 0 500 700">
<rect width="500" height="700" rx="40" fill="${t.bg}"/>
<text x="250" y="90" text-anchor="middle" font-family="Tahoma" font-size="40" font-weight="bold" fill="${t.fg}">${esc(d.name)}</text>
<circle cx="250" cy="270" r="105" fill="none" stroke="${t.accent}" stroke-width="5"/>
<text x="250" y="285" text-anchor="middle" font-family="Tahoma" font-size="34" fill="${t.accent}">TAP</text>
<text x="250" y="445" text-anchor="middle" font-family="Tahoma" font-size="30" font-weight="bold" fill="${t.fg}">گوشی را اینجا نزدیک کن</text>
<text x="250" y="495" text-anchor="middle" font-family="Tahoma" font-size="24" fill="${t.fg}">${esc(d.slogan)}</text>
<text x="250" y="555" text-anchor="middle" font-family="monospace" font-size="24" fill="${t.accent}">${esc(d.link)}/${d.from}</text>
<text x="250" y="650" text-anchor="middle" font-family="Tahoma" font-size="34" font-weight="bold" fill="${t.fg}">میز ${d.from}</text>
</svg>`;
const a = document.createElement("a");
a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
a.download = "tapino-card.svg"; a.click();
URL.revokeObjectURL(a.href);
toast("کارت نمونه دانلود شد");
};
const cost = () => {
const n = Number($("#cost-n").value) || 0;
const total = n * ((Number($("#cost-card").value) || 0) + (Number($("#cost-print").value) || 0));
$("#cost-out").textContent = `برآورد مجموع: ${formatPrice(total)} (یک‌باره، بدون اشتراک ماهانه)`;
};
["cost-n", "cost-card", "cost-print"].forEach((id) => $("#" + id).oninput = cost);
cost();
}
/* ---------- guide ---------- */
function guideView() {
return `
<section class="wrap section" style="padding-top:34px;max-width:860px">
<span class="tag">راهنمای مدیر</span>
<h1 style="font-size:clamp(28px,5vw,42px)">ثبت NFC، چاپ کارت و امنیت</h1>
<p class="lead">این راهنما را یک بار انجام می‌دهی؛ بعد از آن تغییر منو و قیمت هیچ ربطی به کارت ندارد و کارت دوباره چاپ یا ثبت نمی‌شود.</p>
<h2>۱. کارت مناسب بخر</h2>
<ul>
<li>تراشه NFC از نوع NTAG213 یا NTAG215 برای لینک منو کافی است؛ برای لینک طولانی‌تر NTAG216 بگیر.</li>
<li>جنس مات، ضدآب و ضدخش انتخاب کن تا لک قهوه و نور کافه اذیت نکند.</li>
<li>استند رومیزی یا کارت داخل قاب شفاف، عمر کارت را بیشتر و جابه‌جایی‌اش را کمتر می‌کند.</li>
</ul>
<h2>۲. لینک منو را روی کارت ثبت کن</h2>
<ol class="guide-steps">
<li>لینک منوی هر میز را از طراح کارت بردار؛ مثل <b dir="ltr">${esc(state.designer.link)}/5</b></li>
<li>در اندروید یا آیفون، یک برنامه ثبت NFC نصب کن و گزینه نوشتن «لینک / URL» را انتخاب کن.</li>
<li>لینک را وارد کن و گوشی را چند ثانیه روی کارت نگه دار تا پیام موفقیت بیاید.</li>
<li>با یک گوشی دیگر کارت را تست کن؛ منو باید بدون نصب برنامه باز شود.</li>
<li>بعد از اطمینان از درستی لینک، کارت را در حالت فقط‌خواندنی قفل کن تا کسی لینکش را عوض نکند.</li>
</ol>
<p class="muted">توجه: قفل‌کردن کارت برگشت‌ناپذیر است؛ اول حتماً تست کن، بعد قفل کن.</p>
<h2>۳. امنیت و ضد کارت جعلی</h2>
<ul>
<li>دامنه و کد بررسی هر میز روی کارت چاپ شده؛ مشتری می‌تواند مقصد لینک را ببیند.</li>
<li>کارت‌ها را داخل استند یا قاب ثابت کن تا کسی کارت دیگری جایش نگذارد.</li>
<li>هر هفته یک بار کارت چند میز را خودت تپ کن و مقصد را چک کن.</li>
<li>رمز پنل مدیر را با کارکنان به اشتراک نگذار؛ برای هر نفر دسترسی جدا تعریف کن.</li>
</ul>
<h2>۴. اگر مشتری نتوانست منو را باز کند</h2>
<ul>
<li>NFC گوشی خاموش است: از تنظیمات گوشی روشنش کند.</li>
<li>قاب خیلی ضخیم یا فلزی است: گوشی را بدون قاب یا از پشت نزدیک کارت کند.</li>
<li>محل آنتن گوشی‌ها فرق دارد: معمولاً بالای پشت گوشی است؛ آرام جابه‌جا کند.</li>
<li>گوشی NFC ندارد: لینک کوتاه یا کد میز روی کارت را در مرورگر وارد کند.</li>
<li>اینترنت ضعیف است: رمز وای‌فای کافه روی منو و کارت در دسترس است.</li>
<li>مشتری گوشی ندارد: چند منوی چاپی ساده کنار صندوق نگه دار.</li>
</ul>
<h2>۵. چک‌لیست قبل از گذاشتن کارت روی میز</h2>
<ul>
<li>لینک هر کارت با شماره همان میز یکی است.</li>
<li>قیمت‌ها و آیتم‌های تمام‌شده در پنل درست‌اند.</li>
<li>کارت با دو گوشی مختلف تست شده است.</li>
<li>کارکنان می‌دانند در یک جمله چطور کار کارت را توضیح دهند: «گوشی‌تون رو به کارت نزدیک کنید، منو باز می‌شه.»</li>
</ul>
<div class="hero-cta" style="justify-content:flex-start">
<a class="btn btn-gold" href="#/designer">ساخت کارت میز</a>
<a class="btn" href="#/menu?table=5">دیدن منوی مشتری</a>
</div>
</section>`;
}
/* ---------- auth (real mode) ---------- */
let authMode = "login";
function loginView() {
return `
<section class="wrap section" style="max-width:480px;padding-top:40px">
<span class="tag">🔒 ورود مدیر</span>
<h1 style="font-size:clamp(26px,5vw,38px)">${authMode === "login" ? "وارد پنل خصوصی‌ات شو" : "حساب مدیر بساز"}</h1>
<p class="lead">هر مدیر فقط کافه و اطلاعات خودش را می‌بیند. مشتری‌ها برای دیدن منو نیازی به حساب ندارند.</p>
<form class="card" id="auth-form">
<div class="field"><label>ایمیل</label><input name="email" type="email" required dir="ltr" style="text-align:left" autocomplete="email" placeholder="you@example.com"/></div>
<div class="field"><label>رمز عبور</label><input name="password" type="password" required minlength="6" dir="ltr" style="text-align:left" autocomplete="${authMode === "login" ? "current-password" : "new-password"}" placeholder="حداقل ۶ حرف"/></div>
<button class="btn btn-gold btn-block" id="auth-submit">${authMode === "login" ? "ورود" : "ثبت‌نام"}</button>
<button type="button" class="btn btn-ghost btn-block" id="auth-toggle" style="margin-top:10px">${authMode === "login" ? "حساب نداری؟ ثبت‌نام کن" : "حساب داری؟ وارد شو"}</button>
</form>
</section>`;
}
function bindLogin() {
$("#auth-toggle").onclick = () => { authMode = authMode === "login" ? "signup" : "login"; route(); };
$("#auth-form").onsubmit = async (e) => {
e.preventDefault();
const f = new FormData(e.target);
const btn = $("#auth-submit");
btn.disabled = true;
try {
if (authMode === "signup") {
const { needsEmailConfirmation } = await db.signUp(f.get("email").trim(), f.get("password"));
if (needsEmailConfirmation) {
toast("ثبت‌نام انجام شد؛ ایمیلت را تأیید کن و بعد وارد شو");
authMode = "login"; route(); return;
}
toast("حسابت ساخته شد؛ خوش آمدی");
} else {
await db.signIn(f.get("email").trim(), f.get("password"));
toast("خوش برگشتی");
}
adminCafeLoaded = false;
location.hash = "#/admin";
route();
} catch (err) {
toast(err.message);
btn.disabled = false;
}
};
}
function createCafeView() {
return `
<section class="wrap section" style="max-width:520px;padding-top:40px">
<span class="tag">قدم اول</span>
<h1 style="font-size:clamp(26px,5vw,38px)">کافه‌ات را بساز</h1>
<p class="lead">این کافه فقط مال حساب توست. شناسه انگلیسی (slug) همان چیزی است که در لینک منوی مشتری و روی کارت NFC می‌آید.</p>
<form class="card" id="cafe-form">
<div class="field"><label>نام کافه یا رستوران</label><input name="name" required placeholder="مثلاً کافه آفتاب"/></div>
<div class="field"><label>شناسه انگلیسی لینک (slug)</label>
<input name="slug" required dir="ltr" style="text-align:left" placeholder="cafe-aftab" pattern="[a-z0-9]+(-[a-z0-9]+)*"/>
<small class="muted">فقط حرف کوچک انگلیسی، عدد و خط تیره؛ حداقل ۳ حرف. بعداً روی کارت چاپ می‌شود، پس خوب انتخابش کن.</small></div>
<button class="btn btn-gold btn-block" id="cafe-submit">ساختن کافه من</button>
<button type="button" class="btn btn-ghost btn-block" id="cafe-logout" style="margin-top:10px">خروج از حساب</button>
</form>
</section>`;
}
function bindCreateCafe() {
$("#cafe-logout").onclick = async () => { await db.signOut(); location.hash = "#/login"; route(); };
$("#cafe-form").onsubmit = async (e) => {
e.preventDefault();
const f = new FormData(e.target);
const slug = normalizeSlug(f.get("slug"));
if (!isValidSlug(slug)) { toast("شناسه لینک معتبر نیست؛ فقط حرف کوچک انگلیسی، عدد و خط تیره"); return; }
const btn = $("#cafe-submit");
btn.disabled = true;
try {
state.cafe = await db.createCafe({ name: f.get("name").trim(), slug });
state.items = []; state.categories = []; state.requests = [];
adminCafeLoaded = true;
toast("کافه‌ات ساخته شد");
route();
} catch (err) {
toast(/duplicate|unique/i.test(err.raw || "") ? "این شناسه قبلاً گرفته شده؛ یک شناسه دیگر انتخاب کن" : err.message);
btn.disabled = false;
}
};
}
function notFoundMenuView(slug) {
return `
<section class="wrap section" style="max-width:560px;text-align:center;padding-top:60px">
<h1 style="font-size:clamp(26px,5vw,38px)">این منو پیدا نشد</h1>
<p class="lead" style="margin:0 auto">کافه‌ای با شناسه <b dir="ltr">${esc(slug)}</b> منتشر نشده است. لینک روی کارت را بررسی کن یا از کارکنان کافه کمک بگیر.</p>
<div class="hero-cta"><a class="btn btn-gold" href="#/">صفحه اصلی تاپینو</a></div>
</section>`;
}
/* ---------- router ---------- */
async function route() {
const hash = location.hash.slice(1) || "/";
const [path, qs] = hash.split("?");
const params = new URLSearchParams(qs || "");
const app = $("#app");
const render = (html, bind) => { app.innerHTML = modeBanner() + html; if (bind) bind(); };
window.scrollTo(0, 0);
try {
if (path === "/menu") {
const slug = parseCafeSlug(location.search, location.hash);
if (IS_REAL && slug) {
render(`<section class="wrap section"><p class="muted">در حال بارگذاری منو…</p></section>`);
const data = await db.loadPublicMenu(slug);
if (!data) { render(notFoundMenuView(slug)); return; }
state.cafe = data.cafe;
state.categories = data.categories;
state.items = data.items;
state.cart = [];
publicCafeId = data.cafe.id;
} else {
publicCafeId = null;
}
render(menuView(params), bindMenu);
} else if (path === "/login") {
if (!IS_REAL) { location.hash = "#/admin"; return; }
if (db.canAccessAdmin()) { location.hash = "#/admin"; return; }
render(loginView(), bindLogin);
} else if (path === "/admin") {
if (IS_REAL && !db.canAccessAdmin()) {
render(loginView(), bindLogin);
return;
}
if (IS_REAL && !adminCafeLoaded) {
render(`<section class="wrap section"><p class="muted">در حال بارگذاری کافه تو…</p></section>`);
const cafe = await db.getMyCafe();
if (!cafe) { render(createCafeView(), bindCreateCafe); return; }
state.cafe = cafe;
const data = await db.listMyItems(cafe.id);
state.categories = data.categories;
state.items = data.items;
state.requests = await db.listMyRequests(cafe.id);
adminCafeLoaded = true;
}
render(adminView(), bindAdmin);
} else if (path === "/designer") { render(designerView(), bindDesigner); }
else if (path === "/guide") { render(guideView()); }
else { render(landingView(), bindLanding); }
} catch (err) {
render(`<section class="wrap section"><div class="empty">${esc(err.message || "خطایی پیش آمد")}<br/><button class="btn btn-gold" id="retry-btn" type="button">تلاش دوباره</button></div></section>`,
() => { const b = $("#retry-btn"); if (b) b.onclick = () => location.reload(); });
}
}
window.addEventListener("hashchange", route);
route();
})();