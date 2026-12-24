// Tapino data layer — Supabase Auth + PostgREST over plain fetch.
// No SDK dependency: works on GitHub Pages and keeps the bundle at zero.
//
// Modes:
//   * demo  — js/config.js is empty. App keeps the local sample data and
//             shows a clear "حالت دمو" banner. Nothing leaves the browser.
//   * real  — config filled. Managers log in with email + password and see
//             ONLY their own cafe (enforced by Row Level Security in
//             supabase/schema.sql, not just by this UI). Customers open
//             #/menu?cafe=<slug> with no account and read the published
//             menu through the anon key; private columns such as item
//             `cost` are never selected here and are not granted to anon.

const SESSION_KEY = "tapino-session-v2";

export function isConfigured(config) {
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

export function modeOf(config) {
  return isConfigured(config) ? "real" : "demo";
}

/** Admin guard decision: demo is open (sample data), real needs a session. */
export function canAccessAdmin(mode, session) {
  if (mode === "demo") return true;
  return Boolean(session && session.access_token && session.user && session.user.id);
}

export function normalizeSlug(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function isValidSlug(slug) {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug || "") && slug.length >= 3 && slug.length <= 60;
}

/**
 * Cafe slug may arrive as ?cafe=slug (before the hash, e.g. on an NFC card)
 * or inside the hash route: #/menu?cafe=slug&table=5
 */
export function parseCafeSlug(search = "", hash = "") {
  const fromSearch = new URLSearchParams(String(search).replace(/^\?/, "")).get("cafe");
  if (fromSearch) return normalizeSlug(fromSearch);
  const qs = String(hash).split("?")[1] || "";
  const fromHash = new URLSearchParams(qs).get("cafe");
  return fromHash ? normalizeSlug(fromHash) : "";
}

export function customerMenuUrl(origin, pathname, slug, table) {
  const base = `${origin}${pathname}#/menu?cafe=${encodeURIComponent(slug)}`;
  return table ? `${base}&table=${encodeURIComponent(table)}` : base;
}

/** DB cafe row → app cafe shape. Never carries owner_id to the customer UI. */
export function mapCafeRow(row) {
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

/**
 * App cafe → DB row. On PATCH (forPatch) slug is omitted entirely: the
 * cafes_guard_identity trigger makes slug immutable, so sending it back
 * (even unchanged through some clients) risks a needless conflict.
 */
export function cafeToRow(cafe, { forPatch = false } = {}) {
  const row = {
    name: cafe.name,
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
  if (!forPatch) row.slug = normalizeSlug(cafe.slug);
  return row;
}

/** DB menu item row → app item shape. Public rows have no cost → cost stays 0. */
export function mapItemRow(row, categoryName = "") {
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

export function itemToRow(item, cafeId, categoryId = null) {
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

/** DB addon row → app addon shape (addons belong to a cafe + optional category). */
export function mapAddonRow(row, categoryName = "") {
  return {
    id: row.id,
    cafeId: row.cafe_id,
    categoryId: row.category_id || null,
    category: categoryName || row.category || null,
    name: row.name || "",
    price: Number(row.price) || 0,
    available: row.is_available !== false,
    sortOrder: Number(row.sort_order) || 0,
  };
}

export function addonToRow(addon, cafeId, categoryId = null) {
  return {
    cafe_id: cafeId,
    category_id: categoryId,
    name: String(addon.name || "").slice(0, 80),
    price: Math.min(100_000_000, Math.max(0, Math.round(Number(addon.price) || 0))),
    is_available: addon.available !== false,
    sort_order: Math.round(Number(addon.sortOrder) || 0),
  };
}

export const PUBLIC_ADDON_COLUMNS = "id,cafe_id,category_id,name,price,is_available,sort_order";

// Public column lists — deliberately exclude cafes.owner_id and menu_items.cost.
export const PUBLIC_CAFE_COLUMNS =
  "id,name,slug,type,city,address,phone,instagram,wifi_password,open_time,close_time,service_rate,tax_rate,order_note,is_published";
export const PUBLIC_ITEM_COLUMNS =
  "id,cafe_id,category_id,name,description,price,popularity,is_available,tags,ingredients,allergens,prep_minutes,kcal,hue,icon,sort_order";
export const OWNER_ITEM_COLUMNS = `${PUBLIC_ITEM_COLUMNS},cost`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v) => UUID_RE.test(String(v ?? ""));

/**
 * Validate/sanitize a customer table request before it leaves the browser.
 * The database repeats these checks (constraints + RLS); this layer only
 * fails fast with a friendly message and strips anything unexpected.
 */
export function sanitizeTableRequest({ cafeId, table, type, total = 0, items = [] } = {}) {
  if (!isUuid(cafeId)) throw new Error("شناسه کافه معتبر نیست");
  if (!["waiter", "bill", "order"].includes(type)) throw new Error("نوع درخواست معتبر نیست");
  const tableNumber = Math.floor(Number(table));
  if (!Number.isFinite(tableNumber) || tableNumber < 1 || tableNumber > 999) {
    throw new Error("شماره میز معتبر نیست");
  }
  const cleanItems = (Array.isArray(items) ? items : []).slice(0, 50).map((l) => ({
    id: String(l?.id ?? "").slice(0, 64),
    qty: Math.min(50, Math.max(1, Math.floor(Number(l?.qty)) || 1)),
    addons: (Array.isArray(l?.addons) ? l.addons : []).slice(0, 10)
      .map((a) => ({ id: String(a?.id ?? a ?? "").slice(0, 64) }))
      .filter((a) => /^[A-Za-z0-9_-]+$/.test(a.id)),
  })).filter((l) => /^[A-Za-z0-9_-]+$/.test(l.id));
  // `total` is NEVER trusted from the client: a BEFORE INSERT trigger in
  // supabase/schema.sql recomputes it from real menu/addon prices of this
  // cafe. We send 0 only to satisfy the column default shape.
  void total;
  return {
    cafe_id: cafeId,
    table_number: tableNumber,
    table_code: `table-${tableNumber}`,
    type,
    total: 0,
    items: cleanItems,
    status: "new",
  };
}

export function friendlyAuthError(message = "") {
  const m = String(message).toLowerCase();
  if (m.includes("invalid login credentials")) return "ایمیل یا رمز عبور اشتباه است.";
  if (m.includes("already registered") || m.includes("already exists")) return "با این ایمیل قبلاً ثبت‌نام شده؛ وارد شو.";
  if (m.includes("password should be at least")) return "رمز عبور باید حداقل ۶ حرف باشد.";
  if (m.includes("email not confirmed")) return "اول ایمیلت را از لینکی که برایت فرستاده شده تأیید کن، بعد وارد شو.";
  if (m.includes("rate_limited")) return "درخواست شما به‌تازگی ثبت شده، لطفاً چند لحظه صبر کنید.";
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

export function createDataLayer(config, { fetchImpl, storage } = {}) {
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
  if (session && session.expires_at && session.expires_at * 1000 < Date.now() && !session.refresh_token) session = null;

  const persistSession = () => {
    if (!store) return;
    if (session) store.setItem(SESSION_KEY, JSON.stringify(session));
    else store.removeItem(SESSION_KEY);
  };

  let refreshing = null;
  /** Exchange refresh_token for a fresh session; clears session on failure. */
  async function refreshSession() {
    if (!session?.refresh_token) return false;
    if (!refreshing) {
      refreshing = (async () => {
        try {
          const data = await rawRequest("/auth/v1/token?grant_type=refresh_token", {
            method: "POST", body: { refresh_token: session.refresh_token }, token: anonKey,
          });
          adoptSession(data);
          return Boolean(session?.access_token);
        } catch {
          session = null;
          persistSession();
          return false;
        } finally { refreshing = null; }
      })();
    }
    return refreshing;
  }

  async function rawRequest(path, { method = "GET", body, token, prefer } = {}) {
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

  /**
   * Authenticated requests: proactively refresh a session expiring within
   * 60s, and on a 401 refresh once and retry the original request once.
   * Public (anon) and auth-endpoint calls never trigger refresh.
   */
  async function request(path, opts = {}) {
    const isAuthCall = path.startsWith("/auth/");
    const usesSession = Boolean(session?.access_token) && (!opts.token || opts.token === session.access_token);
    if (!isAuthCall && usesSession && session.expires_at && session.expires_at * 1000 < Date.now() + 60_000) {
      await refreshSession();
    }
    try {
      return await rawRequest(path, opts);
    } catch (err) {
      if (!isAuthCall && usesSession && err.status === 401 && await refreshSession()) {
        return rawRequest(path, { ...opts, token: session.access_token });
      }
      throw err;
    }
  }

  const authToken = () => session?.access_token;
  const rest = (path, opts = {}) => request(`/rest/v1${path}`, { token: authToken(), ...opts });
  // Public reads always use the anon key, even if a manager is logged in,
  // so they exercise exactly the customer-facing RLS policies.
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
    refreshSession,
    canAccessAdmin: () => canAccessAdmin(mode, session),

    async signUp(email, password) {
      const data = await request("/auth/v1/signup", { method: "POST", body: { email, password } });
      // With email confirmation ON, Supabase returns a user but no session.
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
        body: cafeToRow(cafe, { forPatch: true }),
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
      const rows = isUuid(item.id)
        ? await rest(`/menu_items?id=eq.${encodeURIComponent(item.id)}`, { method: "PATCH", prefer: "return=representation", body: row })
        : await rest("/menu_items", { method: "POST", prefer: "return=representation", body: row });
      return mapItemRow(rows[0], item.category);
    },

    async listAddons(cafeId) {
      const [cats, rows] = await Promise.all([
        this.listCategories(cafeId),
        rest(`/addons?cafe_id=eq.${encodeURIComponent(cafeId)}&select=${PUBLIC_ADDON_COLUMNS}&order=sort_order.asc,created_at.asc`),
      ]);
      const catName = new Map(cats.map((c) => [c.id, c.name]));
      return rows.map((r) => mapAddonRow(r, catName.get(r.category_id) || null));
    },

    async saveAddon(addon, cafeId) {
      const cat = addon.category ? await this.ensureCategory(cafeId, addon.category) : null;
      const row = addonToRow(addon, cafeId, cat?.id || null);
      const rows = isUuid(addon.id)
        ? await rest(`/addons?id=eq.${encodeURIComponent(addon.id)}`, { method: "PATCH", prefer: "return=representation", body: row })
        : await rest("/addons", { method: "POST", prefer: "return=representation", body: row });
      return mapAddonRow(rows[0], addon.category || null);
    },

    async deleteAddon(id) {
      await rest(`/addons?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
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
      const [cats, rows, addonRows] = await Promise.all([
        publicRest(`/categories?cafe_id=eq.${encodeURIComponent(cafe.id)}&select=id,name,sort_order&order=sort_order.asc,created_at.asc`),
        publicRest(`/menu_items?cafe_id=eq.${encodeURIComponent(cafe.id)}&select=${PUBLIC_ITEM_COLUMNS}&order=sort_order.asc,created_at.asc`),
        publicRest(`/addons?cafe_id=eq.${encodeURIComponent(cafe.id)}&select=${PUBLIC_ADDON_COLUMNS}&order=sort_order.asc,created_at.asc`),
      ]);
      const catName = new Map(cats.map((c) => [c.id, c.name]));
      return {
        cafe,
        categories: cats.map((c) => c.name),
        items: rows.map((r) => mapItemRow(r, catName.get(r.category_id) || "")),
        addons: addonRows.map((r) => mapAddonRow(r, catName.get(r.category_id) || null)),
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
