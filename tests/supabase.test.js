import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  isConfigured, modeOf, canAccessAdmin, normalizeSlug, isValidSlug,
  parseCafeSlug, customerMenuUrl, mapCafeRow, mapItemRow, itemToRow,
  createDataLayer, PUBLIC_ITEM_COLUMNS, PUBLIC_CAFE_COLUMNS,
} from "../js/supabase-client.js";

test("empty or placeholder config stays in demo mode", () => {
  assert.equal(isConfigured({ url: "", anonKey: "" }), false);
  assert.equal(isConfigured(null), false);
  assert.equal(isConfigured({ url: "https://YOUR-PROJECT-REF.supabase.co", anonKey: "x" }), false);
  assert.equal(modeOf({ url: "", anonKey: "" }), "demo");
  assert.equal(isConfigured({ url: "https://abcdefgh.supabase.co", anonKey: "anon-key" }), true);
  assert.equal(modeOf({ url: "https://abcdefgh.supabase.co", anonKey: "anon-key" }), "real");
});

test("admin guard: demo open, real requires session", () => {
  assert.equal(canAccessAdmin("demo", null), true);
  assert.equal(canAccessAdmin("real", null), false);
  assert.equal(canAccessAdmin("real", { access_token: "t" }), false);
  assert.equal(canAccessAdmin("real", { access_token: "t", user: { id: "u1" } }), true);
});

test("slug normalize + validate", () => {
  assert.equal(normalizeSlug(" Cafe Aftab! "), "cafe-aftab");
  assert.equal(normalizeSlug("--a--b--"), "a-b");
  assert.equal(isValidSlug("cafe-aftab"), true);
  assert.equal(isValidSlug("ab"), false);
  assert.equal(isValidSlug("Cafe"), false);
  assert.equal(isValidSlug("-cafe"), false);
});

test("parseCafeSlug supports ?cafe= before hash and inside hash", () => {
  assert.equal(parseCafeSlug("?cafe=cafe-aftab", "#/menu?table=5"), "cafe-aftab");
  assert.equal(parseCafeSlug("", "#/menu?cafe=cafe-aftab&table=5"), "cafe-aftab");
  assert.equal(parseCafeSlug("", "#/menu"), "");
  assert.equal(customerMenuUrl("https://herapn.github.io", "/tapino/", "cafe-aftab", 5),
    "https://herapn.github.io/tapino/#/menu?cafe=cafe-aftab&table=5");
});

test("public column lists never expose cost or owner_id", () => {
  assert.ok(!PUBLIC_ITEM_COLUMNS.split(",").includes("cost"));
  assert.ok(!PUBLIC_CAFE_COLUMNS.split(",").includes("owner_id"));
});

test("row mapping: public item has no cost, owner item keeps it", () => {
  const pub = mapItemRow({ id: "i1", cafe_id: "c1", name: "لاته", price: 145000, is_available: true }, "قهوه");
  assert.equal(pub.cost, 0);
  assert.equal(pub.category, "قهوه");
  assert.equal(pub.available, true);
  const own = mapItemRow({ id: "i1", cafe_id: "c1", name: "لاته", price: 145000, cost: 52000 }, "قهوه");
  assert.equal(own.cost, 52000);
  const row = itemToRow({ name: "لاته", price: 145000.6, cost: 52000, available: false }, "c1", "cat1");
  assert.equal(row.cafe_id, "c1");
  assert.equal(row.category_id, "cat1");
  assert.equal(row.price, 145001);
  assert.equal(row.is_available, false);
});

test("mapCafeRow maps hours/rates and drops owner", () => {
  const cafe = mapCafeRow({
    id: "c1", owner_id: "secret-owner", name: "کافه", slug: "cafe",
    open_time: "08:00", close_time: "23:30", service_rate: "0.10", tax_rate: 0.1,
    wifi_password: "w", is_published: true,
  });
  assert.equal(cafe.hours.open, "08:00");
  assert.equal(cafe.serviceRate, 0.1);
  assert.equal(cafe.wifi, "w");
  assert.equal(cafe.isPublished, true);
  assert.ok(!("owner_id" in cafe) && !("ownerId" in cafe));
});

test("data layer: public menu uses anon key and public columns only", async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    const json = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
    if (url.includes("/cafes?")) return json([{ id: "c1", name: "کافه", slug: "cafe", is_published: true }]);
    if (url.includes("/categories?")) return json([{ id: "cat1", name: "قهوه" }]);
    if (url.includes("/menu_items?")) return json([{ id: "i1", cafe_id: "c1", category_id: "cat1", name: "لاته", price: 1000 }]);
    return json([]);
  };
  const db = createDataLayer(
    { url: "https://abcdefgh.supabase.co", anonKey: "anon-key" },
    { fetchImpl, storage: null },
  );
  const data = await db.loadPublicMenu("cafe");
  assert.equal(data.cafe.slug, "cafe");
  assert.equal(data.items[0].category, "قهوه");
  assert.equal(data.items[0].cost, 0);
  for (const c of calls) {
    assert.equal(c.opts.headers.Authorization, "Bearer anon-key");
    assert.ok(!c.url.includes("cost"), `public query must not select cost: ${c.url}`);
    assert.ok(!c.url.includes("owner_id"), `public query must not select owner_id: ${c.url}`);
  }
});

test("data layer: demo mode makes no network identity", () => {
  const db = createDataLayer({ url: "", anonKey: "" }, { storage: null });
  assert.equal(db.mode, "demo");
  assert.equal(db.isReal, false);
  assert.equal(db.canAccessAdmin(), true);
});

test("schema.sql enables RLS everywhere with owner + public policies, no secrets", () => {
  const sql = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  for (const t of ["profiles", "cafes", "categories", "menu_items", "table_requests"]) {
    assert.ok(sql.includes(`alter table public.${t} enable row level security`), `RLS on ${t}`);
  }
  assert.ok(sql.includes("owner_id = auth.uid()"));
  assert.ok(sql.includes("tapino_owns_cafe"));
  assert.ok(sql.includes("is_published = true"));
  assert.ok(!/service_role\s*[:=]\s*['"][^'"]+['"]/.test(sql), "no service_role secret value");
  assert.ok(!/eyJ[A-Za-z0-9_-]{20,}/.test(sql), "no JWT-looking secret in schema");
  const config = readFileSync(new URL("../js/config.js", import.meta.url), "utf8");
  const example = readFileSync(new URL("../js/config.example.js", import.meta.url), "utf8");
  assert.ok(!/eyJ[A-Za-z0-9_-]{20,}/.test(config + example), "no real key in config files");
});
