import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  normalize, cartTotals, splitBill, isOpenNow, isValidTime,
  validateItem, sanitizeItems, filterItems,
} from "../js/core.js";
import { SAMPLE_ADDONS, addonsFor } from "../js/data.js";
import {
  cafeToRow, sanitizeTableRequest, createDataLayer, mapAddonRow, addonToRow,
} from "../js/supabase-client.js";

const root = new URL("..", import.meta.url).pathname;
const read = (f) => readFileSync(join(root, f), "utf8");

test("normalize folds ZWNJ, Arabic letters and Persian/Arabic digits", () => {
  assert.equal(normalize("می‌خواهم"), "میخواهم");
  assert.equal(normalize("كافه يزد"), "کافهیزد");
  assert.equal(normalize("مدرسة"), "مدرسه");
  assert.equal(normalize("أحمد إبراهيم مؤمن"), "احمدابراهیممومن");
  assert.equal(normalize("میز ۵ و ٣"), "میز5و3");
  const items = [{ id: "a", name: "قهوهٔ ترک", category: "قهوه", price: 1, popularity: 1 }];
  assert.equal(filterItems(items, { query: "قهوه ترک" }).length, 1);
});

test("validateItem: finite cost required, negative-margin warning", () => {
  assert.ok(validateItem({ name: "x", category: "c", price: 100, cost: "abc" })
    .some((m) => m.includes("عدد")));
  const warn = validateItem({ name: "x", category: "c", price: 100, cost: 150 });
  assert.ok(warn.some((m) => m.startsWith("هشدار:") && m.includes("حاشیه سود منفی")));
  assert.deepEqual(validateItem({ name: "x", category: "c", price: 100, cost: 50 }), []);
});

test("sanitizeItems never produces duplicate ids", () => {
  const items = sanitizeItems([
    { id: "a", name: "۱", price: 1 },
    { id: "a", name: "۲", price: 1 },
    { id: "a-2", name: "۳", price: 1 },
    { id: "a", name: "۴", price: 1 },
  ]);
  const ids = items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length, ids.join(","));
});

test("cartTotals tax base is explicit and configurable", () => {
  const items = [{ id: "a", price: 100000 }];
  const cart = [{ id: "a", qty: 1, addons: [] }];
  const withService = cartTotals(cart, items, { serviceRate: 0.1, taxRate: 0.1 });
  assert.equal(withService.taxBase, "subtotal+service");
  assert.equal(withService.tax, 11000);
  const subtotalOnly = cartTotals(cart, items, { serviceRate: 0.1, taxRate: 0.1, taxBase: "subtotal" });
  assert.equal(subtotalOnly.tax, 10000);
  assert.equal(subtotalOnly.total, 120000);
});

test("isOpenNow validates HH:MM and equal open/close is explicit", () => {
  const at = (h, m = 0) => new Date(2026, 0, 1, h, m);
  assert.equal(isValidTime("08:00"), true);
  assert.equal(isValidTime("8:00"), false);
  assert.equal(isValidTime("24:00"), false);
  assert.equal(isValidTime("12:60"), false);
  assert.equal(isOpenNow({ open: "8am", close: "23:00" }, at(12)), null);
  assert.equal(isOpenNow({ open: "25:00", close: "23:00" }, at(12)), null);
  assert.equal(isOpenNow({ open: "00:00", close: "00:00" }, at(3)), false);
  assert.equal(isOpenNow({ open: "00:00", close: "00:00", is24Hours: true }, at(3)), true);
  assert.equal(isOpenNow({ open: "09:00", close: "09:00" }, at(23)), false);
});

test("splitBill difference is exact", () => {
  const sp = splitBill(326700, 4);
  assert.equal(sp.perPerson, 82000);
  assert.equal(sp.totalCollected - 326700, sp.difference);
});

test("addons belong to cafe/category, not a global list", () => {
  const latte = { category: "قهوه و نوشیدنی گرم" };
  const burger = { category: "غذای اصلی" };
  assert.deepEqual(addonsFor(SAMPLE_ADDONS, latte, "tapino-cafe").map((a) => a.id),
    ["extra-shot", "oat-milk"]);
  assert.deepEqual(addonsFor(SAMPLE_ADDONS, burger, "tapino-cafe").map((a) => a.id),
    ["extra-cheese"]);
  assert.equal(addonsFor(SAMPLE_ADDONS, latte, "other-cafe").length, 0);
  const row = addonToRow({ name: "پنیر", price: 1000.4 }, "cafe-1", "cat-1");
  assert.equal(row.cafe_id, "cafe-1");
  assert.equal(row.category_id, "cat-1");
  assert.equal(mapAddonRow({ id: "a1", cafe_id: "c1", name: "پنیر", price: 1000 }, "غذا").category, "غذا");
});

test("cafeToRow omits slug on PATCH, keeps it on insert", () => {
  const cafe = { name: "کافه", slug: "Cafe Aftab", hours: { open: "08:00", close: "23:00" } };
  assert.equal(cafeToRow(cafe).slug, "cafe-aftab");
  assert.ok(!("slug" in cafeToRow(cafe, { forPatch: true })));
});

test("sanitizeTableRequest sends total 0 and normalized addon objects", () => {
  const cafeId = "123e4567-e89b-12d3-a456-426614174000";
  const itemId = "123e4567-e89b-12d3-a456-426614174001";
  const addonId = "123e4567-e89b-12d3-a456-426614174002";
  const req = sanitizeTableRequest({
    cafeId, table: 3, type: "order", total: 1,
    items: [{ id: itemId, qty: 2, addons: [addonId, { id: addonId }] }],
  });
  assert.equal(req.total, 0);
  assert.deepEqual(req.items[0].addons, [{ id: addonId }, { id: addonId }]);
});

test("data layer refreshes token on 401 and retries once", async () => {
  const calls = [];
  let restCalls = 0;
  const json = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body) });
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    if (url.includes("grant_type=refresh_token")) {
      return json(200, {
        access_token: "fresh-token", refresh_token: "r2",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: "u1", email: "a@b.c" },
      });
    }
    restCalls += 1;
    if (restCalls === 1) return json(401, { message: "JWT expired" });
    return json(200, [{ id: "c1", name: "کافه", slug: "cafe" }]);
  };
  const storage = {
    _v: JSON.stringify({
      access_token: "stale-token", refresh_token: "r1",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: "u1", email: "a@b.c" },
    }),
    getItem() { return this._v; },
    setItem(k, v) { this._v = v; },
    removeItem() { this._v = null; },
  };
  const db = createDataLayer(
    { url: "https://abcdefgh.supabase.co", anonKey: "anon-key" },
    { fetchImpl, storage },
  );
  const cafe = await db.getMyCafe();
  assert.equal(cafe.slug, "cafe");
  assert.equal(restCalls, 2);
  assert.ok(calls.some((c) => c.url.includes("grant_type=refresh_token")));
  assert.equal(calls.at(-1).opts.headers.Authorization, "Bearer fresh-token");
  assert.equal(db.getSession().access_token, "fresh-token");
});

test("schema: server-side total, rate limit, composite category FK, addons RLS", () => {
  const sql = read("supabase/schema.sql");
  assert.match(sql, /tapino_prepare_table_request/);
  assert.match(sql, /before insert on public\.table_requests/);
  assert.match(sql, /new\.total := computed/);
  assert.match(sql, /RATE_LIMITED/);
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /foreign key \(category_id, cafe_id\)\s+references public\.categories \(id, cafe_id\)/);
  assert.match(sql, /create table if not exists public\.addons/);
  assert.match(sql, /alter table public\.addons enable row level security/);
  assert.match(sql, /alter table public\.addons force row level security/);
  assert.ok(!/grant insert \([^)]*\btotal\b[^)]*\)\s+on public\.table_requests to anon/.test(sql),
    "anon must not insert total");
});

test("UI: hamburger nav, hero, reduced motion, large-text on html, og png", () => {
  const html = read("index.html");
  const css = read("css/style.css");
  const app = read("js/app.js");
  assert.match(html, /id="nav-toggle"[^>]*aria-expanded="false"[^>]*aria-controls="topnav"/);
  assert.match(html, /og:image" content="https:\/\/herapn\.github\.io\/tapino\/assets\/tapino-og\.png"/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /html\.large-text\{font-size:/);
  assert.ok(!/body\.large-text/.test(css));
  assert.match(css, /backdrop-filter:blur/);
  assert.match(css, /\.grid-4\{/);
  assert.match(app, /hero-grid/);
  assert.match(app, /trust-tags/);
  assert.match(app, /feature-row reverse/);
  assert.match(app, /final-cta/);
  assert.match(app, /confirmAction/);
  assert.match(app, /adminCafeLoaded = false;\s+adminCafeId = null;/);
  assert.ok(!/document\.body\.classList\.toggle\("large-text"\)/.test(app));
});

test("tooling: node static server, CI build+bundle check, README tree", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.scripts.start, "node scripts/dev-server.mjs");
  assert.ok(!JSON.stringify(pkg).includes("python3"));
  assert.ok(!pkg.dependencies && !pkg.devDependencies, "zero npm dependencies");
  const ci = read(".github/workflows/ci.yml");
  assert.match(ci, /node-version: 20/);
  assert.match(ci, /npm test/);
  assert.match(ci, /npm run build/);
  assert.match(ci, /git diff --exit-code -- js\/bundle\.js/);
  const readme = read("README.md");
  assert.match(readme, /scripts\//);
  assert.match(readme, /\.github\//);
  assert.match(readme, /tapino-mascot\.gif/);
  const deploy = read("docs/deploy.md");
  assert.match(deploy, /X-Content-Type-Options: nosniff/);
  assert.match(deploy, /Content-Security-Policy:/);
});
