import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalize, validateItem, validateItemDetailed, sanitizeItems, cartTotals, isOpenNow, splitBill } from "../js/core.js";
import { SAMPLE_ADDONS, addonsFor } from "../js/data.js";
import { sanitizeTableRequest, friendlyAuthError } from "../js/supabase-client.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("v5 normalize: ZWNJ, digits, Arabic letters, spacing", () => {
  assert.equal(normalize("لاته‌سرد"), normalize("لاته سرد"));
  assert.equal(normalize("اسپرسو دبل"), normalize("اسپرسودبل"));
  assert.equal(normalize("قهوه ۱۲۳"), normalize("قهوه123"));
  assert.equal(normalize("٤٥٦"), "456");
  assert.equal(normalize("كافه يزد"), normalize("کافه یزد"));
  assert.equal(normalize("مدرسة"), normalize("مدرسه"));
  assert.equal(normalize("آیس"), normalize("ايس"));
  assert.equal(normalize("مؤسسه"), normalize("موسسه"));
});

test("v5 validateItem: finite cost/price + negative margin warning", () => {
  assert.ok(validateItem({ name: "x", category: "c", price: 100, cost: NaN }).length);
  assert.ok(validateItem({ name: "x", category: "c", price: Infinity, cost: 1 }).length);
  const d = validateItemDetailed({ name: "x", category: "c", price: 100, cost: 150 });
  assert.equal(d.errors.length, 0);
  assert.equal(d.warnings.length, 1);
});

test("v5 sanitizeItems id collision scenario", () => {
  const out = sanitizeItems([
    { id: "item", name: "a", price: 1 }, { id: "item", name: "b", price: 1 },
    { id: "item-2", name: "c", price: 1 },
  ]);
  assert.equal(new Set(out.map((i) => i.id)).size, 3);
});

test("v5 cartTotals taxOnService both modes", () => {
  const items = [{ id: "a", price: 100000 }];
  assert.equal(cartTotals([{ id: "a", qty: 1 }], items, { taxOnService: true }).tax, 11000);
  assert.equal(cartTotals([{ id: "a", qty: 1 }], items, { taxOnService: false }).tax, 10000);
});

test("v5 isOpenNow invalid, overnight, equal explicit", () => {
  assert.equal(isOpenNow({ open: "25:00", close: "23:00" }), null);
  assert.equal(isOpenNow({ open: "8:00", close: "23:00" }), null);
  const at = (h) => new Date(2026, 0, 1, h, 0);
  assert.equal(isOpenNow({ open: "18:00", close: "02:00" }, at(1)), true);
  assert.equal(isOpenNow({ open: "18:00", close: "02:00" }, at(12)), false);
  assert.equal(isOpenNow({ open: "08:00", close: "08:00" }, at(12)), false);
  assert.equal(isOpenNow({ open: "08:00", close: "08:00", is24Hours: true }, at(12)), true);
});

test("v5 splitBill exact fields", () => {
  const sp = splitBill(100000, 3);
  assert.equal(sp.perPerson, 34000);
  assert.equal(sp.totalCollected, 102000);
  assert.equal(sp.roundingSurplus, 2000);
  assert.ok(Math.abs(sp.exactPerPerson - 100000 / 3) < 1e-9);
});

test("v5 addons cafe/category scoped", () => {
  const item = { category: "قهوه و نوشیدنی گرم" };
  assert.ok(addonsFor(SAMPLE_ADDONS, item, "tapino-cafe").length >= 2);
  assert.equal(addonsFor(SAMPLE_ADDONS, item, "other-cafe").length, 0);
});

test("v5 table request sanitize + rate limit message", () => {
  const r = sanitizeTableRequest({ cafeId: "123e4567-e89b-12d3-a456-426614174000", table: 5, type: "order", total: 999, items: [{ id: "x", qty: 99 }] });
  assert.equal(r.total, 0);
  assert.equal(r.items[0].qty, 50);
  assert.equal(r.table_code, "table-5");
  assert.match(friendlyAuthError("RATE_LIMITED"), /چند لحظه صبر/);
});

test("v5 static: schema hardening, tokens, no ineffective meta", () => {
  const sql = read("supabase/schema.sql");
  assert.match(sql, /RATE_LIMITED/);
  assert.match(sql, /interval '30 seconds'/);
  assert.match(sql, /interval '5 minutes'/);
  assert.match(sql, /table_code, created_at desc/);
  assert.match(sql, /create table if not exists public\.menu_addons/);
  assert.match(sql, /foreign key \(category_id, cafe_id\)/);
  assert.match(sql, /tax_on_service/);
  assert.doesNotMatch(read("index.html"), /X-Content-Type-Options/);
  assert.match(read("index.html"), /tapino-og\.png/);
  const css = read("css/style.css");
  for (const t of ["--bg-canvas", "--bg-glass", "--border-subtle", "--accent-gold", "--text-primary", "--status-success", "--space-10", "--radius-xl", "--ease-standard", "tabular-nums", 'data-theme="light"', "scroll-snap-type"])
    assert.ok(css.includes(t), t);
  const app = read("js/app.js");
  assert.match(app, /بازگردانی \/ Undo/);
  assert.match(app, /cooldownUntil/);
  assert.match(app, /searchTimer/);
  assert.doesNotMatch(app, /onclick=/);
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.version, "0.5.0");
  assert.equal(pkg.scripts.start, "node scripts/dev-server.mjs");
  assert.ok(!pkg.dependencies && !pkg.devDependencies);
});
