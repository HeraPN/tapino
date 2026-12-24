// Tapino core logic — pure functions, shared by the browser app and Node tests.

export const faNum = (n) =>
  Number(n || 0).toLocaleString("fa-IR", { maximumFractionDigits: 0 });

export const formatPrice = (n) => `${faNum(Math.round(Number(n) || 0))} تومان`;

export function roundPrice(price, step = 1000) {
  if (!step || step <= 1) return Math.round(price);
  return Math.round(price / step) * step;
}

/** Bulk price change. mode: 'percent' | 'fixed'. Returns new items array. */
export function bulkPriceChange(items, { mode = "percent", value = 0, roundStep = 1000, category = null } = {}) {
  return items.map((item) => {
    if (category && item.category !== category) return { ...item };
    const raw = mode === "percent" ? item.price * (1 + value / 100) : item.price + value;
    return { ...item, price: Math.max(0, roundPrice(raw, roundStep)) };
  });
}

/**
 * Cart totals. Tax base is explicit and configurable:
 *   taxBase: "subtotal+service" (default, Iranian VAT practice: tax applies
 *            to the amount actually charged, service included)
 *          | "subtotal" (tax only on items, service untaxed)
 */
export function cartTotals(cart, items, { serviceRate = 0.1, taxRate = 0.1, taxBase = null, taxOnService = true } = {}) {
  // taxOnService is the explicit cafe-level flag (default true, documented):
  // true  -> tax on subtotal + service; false -> tax only on subtotal.
  // Legacy taxBase string still accepted and wins when provided.
  if (!taxBase) taxBase = taxOnService ? "subtotal+service" : "subtotal";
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
  const tax = Math.round((taxBase === "subtotal" ? subtotal : subtotal + service) * taxRate);
  return { subtotal, service, tax, taxBase, taxOnService: taxBase !== "subtotal", total: subtotal + service + tax, count };
}

/**
 * Split a bill, rounding each share UP to the next 1,000 Toman.
 * Returns the exact rounding difference so the UI can show it transparently:
 * { perPerson, people, totalCollected, difference } where
 * difference = totalCollected - total (>= 0).
 */
export function splitBill(total, people) {
  const n = Math.max(1, Math.floor(people) || 1);
  const amount = Math.max(0, Number(total) || 0);
  const perPerson = Math.ceil(amount / n / 1000) * 1000;
  const totalCollected = perPerson * n;
  const roundingSurplus = totalCollected - amount;
  return { perPerson, exactPerPerson: amount / n, people: n, totalCollected, roundingSurplus, difference: roundingSurplus };
}

/**
 * Persian/Arabic text normalization for search: ZWNJ and tatweel removed,
 * Arabic letter variants folded to Persian, Persian/Arabic digits to Latin.
 */
export function normalize(s) {
  return String(s || "")
    .replace(/[\u200c\u0640\u064b-\u0652\u0654\u0655\u0670]/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .replace(/[أإآ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();
}

export function filterItems(items, { query = "", category = "همه", tag = null, onlyAvailable = false, sort = "popular" } = {}) {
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

export function marginOf(item) {
  if (!item.price) return 0;
  return (item.price - (item.cost || 0)) / item.price;
}

/** Menu engineering: star / plowhorse / puzzle / dog based on margin + popularity. */
export function menuEngineering(items) {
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

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isValidTime = (t) => TIME_RE.test(String(t || ""));

/**
 * Open now? Returns null for missing/invalid HH:MM input.
 * open === close is explicit: open 24h only when hours.is24Hours === true,
 * otherwise treated as closed (never silently always-open).
 * close < open means it closes after midnight.
 */
export function isOpenNow(hours, now = new Date()) {
  if (!hours || !isValidTime(hours.open) || !isValidTime(hours.close)) return null;
  if (hours.open === hours.close) return hours.is24Hours === true;
  const toMin = (t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const cur = now.getHours() * 60 + now.getMinutes();
  const open = toMin(hours.open);
  let close = toMin(hours.close);
  if (close <= open) close += 24 * 60; // closes after midnight
  const curAdj = cur < open && close > 24 * 60 ? cur + 24 * 60 : cur;
  return curAdj >= open && curAdj < close;
}

export function shortCode(cafeSlug, table) {
  return `${String(cafeSlug || "tapino").toLowerCase().replace(/[^a-z0-9-]/g, "")}-${table}`;
}

export function validateItemDetailed(item) {
  const errors = [];
  const warnings = [];
  if (!item.name || !item.name.trim()) errors.push("نام آیتم لازم است.");
  if (!item.category) errors.push("دسته‌بندی لازم است.");
  if (String(item.name || "").length > LIMITS.name) errors.push("نام آیتم خیلی طولانی است.");
  if (String(item.desc || "").length > LIMITS.desc) errors.push("توضیح آیتم خیلی طولانی است.");
  if (!Number.isFinite(Number(item.price))) errors.push("قیمت باید عدد باشد.");
  else if (!(Number(item.price) > 0)) errors.push("قیمت باید بیشتر از صفر باشد.");
  if (Number(item.price) > LIMITS.price) errors.push("قیمت بیش از حد بزرگ است.");
  if (item.cost != null && !Number.isFinite(Number(item.cost))) errors.push("هزینه مواد باید عدد باشد.");
  else if (item.cost != null && Number(item.cost) < 0) errors.push("هزینه مواد نمی‌تواند منفی باشد.");
  if (Number.isFinite(Number(item.cost)) && Number(item.price) > 0 && Number(item.cost) > Number(item.price)) {
    warnings.push("هشدار: هزینه مواد از قیمت فروش بیشتر است؛ حاشیه سود منفی می‌شود.");
  }
  return { errors, warnings };
}

/** Back-compat: flat list of errors + warnings (warnings prefixed هشدار:). */
export function validateItem(item) {
  const { errors, warnings } = validateItemDetailed(item);
  return [...errors, ...warnings];
}

/* ---------- security helpers ---------- */

/** Escape any user-supplied text before putting it into HTML (XSS guard). */
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

export const LIMITS = { name: 80, category: 60, desc: 300, tag: 30, price: 100_000_000, items: 500 };

/** Ids that are safe inside HTML attributes / selectors without escaping surprises. */
export function isSafeId(id) {
  return /^[A-Za-z0-9_-]{1,64}$/.test(String(id ?? ""));
}

export function clampNumber(value, min, max, fallback = 0) {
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
export function sanitizeItem(raw, index = 0) {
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
export function sanitizeItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const seen = new Set();
  const out = [];
  for (const [i, raw] of rawItems.slice(0, LIMITS.items).entries()) {
    const item = sanitizeItem(raw, i);
    if (!item) continue;
    let candidate = item.id;
    let suffix = i + 1;
    while (seen.has(candidate)) candidate = `${item.id}-${suffix++}`;
    item.id = candidate;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}
