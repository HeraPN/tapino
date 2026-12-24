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

export function cartTotals(cart, items, { serviceRate = 0.1, taxRate = 0.1 } = {}) {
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

export function splitBill(total, people) {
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

export function isOpenNow(hours, now = new Date()) {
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

export function shortCode(cafeSlug, table) {
  return `${String(cafeSlug || "tapino").toLowerCase().replace(/[^a-z0-9-]/g, "")}-${table}`;
}

export function validateItem(item) {
  const errors = [];
  if (!item.name || !item.name.trim()) errors.push("نام آیتم لازم است.");
  if (!item.category) errors.push("دسته‌بندی لازم است.");
  if (!(Number(item.price) > 0)) errors.push("قیمت باید بیشتر از صفر باشد.");
  if (item.cost != null && Number(item.cost) < 0) errors.push("هزینه مواد نمی‌تواند منفی باشد.");
  return errors;
}
