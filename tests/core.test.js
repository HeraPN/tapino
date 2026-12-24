import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatPrice, roundPrice, bulkPriceChange, cartTotals, splitBill,
  filterItems, menuEngineering, isOpenNow, shortCode, validateItem,
} from "../js/core.js";
import { SAMPLE_ITEMS } from "../js/data.js";

test("formatPrice uses Persian digits and Toman", () => {
  assert.equal(formatPrice(145000), "۱۴۵٬۰۰۰ تومان");
  assert.equal(formatPrice(0), "۰ تومان");
});

test("roundPrice rounds to step", () => {
  assert.equal(roundPrice(147300, 1000), 147000);
  assert.equal(roundPrice(147600, 1000), 148000);
  assert.equal(roundPrice(147600, 1), 147600);
});

test("bulkPriceChange percent with rounding, category scoped", () => {
  const items = [
    { id: "a", category: "قهوه", price: 100000 },
    { id: "b", category: "غذا", price: 200000 },
  ];
  const out = bulkPriceChange(items, { mode: "percent", value: 10, roundStep: 1000, category: "قهوه" });
  assert.equal(out[0].price, 110000);
  assert.equal(out[1].price, 200000);
  assert.equal(items[0].price, 100000, "original not mutated");
});

test("bulkPriceChange fixed amount never goes below zero", () => {
  const out = bulkPriceChange([{ id: "a", price: 5000 }], { mode: "fixed", value: -9000, roundStep: 1 });
  assert.equal(out[0].price, 0);
});

test("cartTotals includes addons, service and tax", () => {
  const items = [{ id: "a", price: 100000 }, { id: "b", price: 50000 }];
  const cart = [
    { id: "a", qty: 2, addons: [{ price: 10000 }] },
    { id: "b", qty: 1, addons: [] },
    { id: "missing", qty: 3, addons: [] },
  ];
  const t = cartTotals(cart, items, { serviceRate: 0.1, taxRate: 0.1 });
  assert.equal(t.subtotal, 270000);
  assert.equal(t.service, 27000);
  assert.equal(t.tax, 29700);
  assert.equal(t.total, 326700);
  assert.equal(t.count, 3);
});

test("splitBill rounds up per person and reports exact difference", () => {
  assert.deepEqual(splitBill(100000, 3),
    { perPerson: 34000, exactPerPerson: 100000 / 3, people: 3, totalCollected: 102000, roundingSurplus: 2000, difference: 2000 });
  assert.equal(splitBill(100000, 0).perPerson, 100000);
  assert.equal(splitBill(100000, 2).difference, 0);
});

test("filterItems searches Persian text and filters tags/availability", () => {
  const byQuery = filterItems(SAMPLE_ITEMS, { query: "لاته" });
  assert.ok(byQuery.length >= 2 && byQuery.every((i) => i.name.includes("لاته") || i.desc.includes("لاته")));
  const veg = filterItems(SAMPLE_ITEMS, { tag: "گیاهی", onlyAvailable: true });
  assert.ok(veg.length > 0 && veg.every((i) => i.tags.includes("گیاهی") && i.available));
  const cheap = filterItems(SAMPLE_ITEMS, { sort: "price-asc" });
  assert.ok(cheap[0].price <= cheap[1].price);
});

test("menuEngineering classifies every item with advice", () => {
  const out = menuEngineering(SAMPLE_ITEMS);
  assert.equal(out.length, SAMPLE_ITEMS.length);
  assert.ok(out.every((e) => ["star", "plowhorse", "puzzle", "dog"].includes(e.kind) && e.advice));
});

test("isOpenNow handles normal and after-midnight hours", () => {
  const at = (h, m = 0) => new Date(2026, 0, 1, h, m);
  assert.equal(isOpenNow({ open: "08:00", close: "23:30" }, at(12)), true);
  assert.equal(isOpenNow({ open: "08:00", close: "23:30" }, at(7)), false);
  assert.equal(isOpenNow({ open: "18:00", close: "02:00" }, at(1)), true);
  assert.equal(isOpenNow({ open: "18:00", close: "02:00" }, at(12)), false);
});

test("shortCode and validateItem", () => {
  assert.equal(shortCode("Tapino Cafe!", 5), "tapinocafe-5");
  assert.deepEqual(validateItem({ name: "لاته", category: "قهوه", price: 1000 }), []);
  assert.ok(validateItem({ name: "", category: "", price: 0 }).length >= 3);
});
