import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { escapeHtml, isSafeId, sanitizeItem, sanitizeItems, validateItem } from "../js/core.js";
import { isValidSlug, normalizeSlug, sanitizeTableRequest } from "../js/supabase-client.js";

const root = new URL("..", import.meta.url).pathname;
const read = (f) => readFileSync(join(root, f), "utf8");

test("escapeHtml neutralizes XSS payloads", () => {
  assert.equal(escapeHtml(`<script>alert(1)</script>`), "&lt;script&gt;alert(1)&lt;/script&gt;");
  assert.equal(escapeHtml(`"><img src=x onerror=alert(1)>`), "&quot;&gt;&lt;img src=x onerror=alert(1)&gt;");
  assert.equal(escapeHtml(`a & b 'c'`), "a &amp; b &#39;c&#39;");
  assert.equal(escapeHtml(null), "");
});

test("sanitizeItems strips unsafe ids, caps lengths and drops invalid items", () => {
  const items = sanitizeItems([
    { id: `x" onmouseover="alert(1)`, name: "<b>لاته</b>", category: "قهوه", price: 1000, hue: 9999, icon: "evil" },
    { id: "ok-1", name: "x".repeat(500), price: 2000 },
    { name: "", price: 1000 },
    { name: "بدون قیمت", price: 0 },
    "not-an-object",
  ]);
  assert.equal(items.length, 2);
  assert.ok(isSafeId(items[0].id));
  assert.equal(items[0].hue, 360);
  assert.equal(items[0].icon, "plate");
  assert.equal(items[1].name.length, 80);
  assert.equal(sanitizeItem(null), null);
  assert.ok(sanitizeItems(Array.from({ length: 900 }, (_, i) => ({ name: "آیتم", price: 1 }))).length <= 500);
});

test("validateItem enforces length and price caps", () => {
  assert.ok(validateItem({ name: "x".repeat(81), category: "c", price: 1 }).length);
  assert.ok(validateItem({ name: "ok", category: "c", price: 10 ** 12 }).length);
  assert.equal(validateItem({ name: "لاته", category: "قهوه", price: 145000, cost: 1 }).length, 0);
});

test("slug validation rejects injection and unsafe characters", () => {
  for (const bad of ["", "ab", "cafe_aftab", "cafe aftab", "../etc", "cafe;drop", "کافه", "-cafe", "cafe-", "a".repeat(61)]) {
    assert.equal(isValidSlug(bad), false, bad);
  }
  assert.equal(isValidSlug("Cafe"), false); // raw slug must already be lowercase
  assert.equal(isValidSlug(normalizeSlug("Cafe-Aftab")), true); // UI normalizes before validating
  assert.equal(isValidSlug("cafe-aftab-2"), true);
});

test("sanitizeTableRequest validates and strips unexpected input", () => {
  const cafeId = "123e4567-e89b-12d3-a456-426614174000";
  const ok = sanitizeTableRequest({
    cafeId, table: 5, type: "order", total: 999999999,
    items: [{ id: "latte", qty: 500, addons: ["x".repeat(200)] }, { id: `a";drop`, qty: 1 }],
  });
  assert.equal(ok.table_number, 5);
  assert.equal(ok.total, 0); // client total is never trusted; DB trigger recomputes
  assert.equal(ok.items.length, 1);
  assert.equal(ok.items[0].qty, 99);
  assert.equal(ok.items[0].addons[0].id.length, 64);
  assert.equal(ok.status, "new");
  assert.throws(() => sanitizeTableRequest({ cafeId: "not-uuid", table: 1, type: "order" }));
  assert.throws(() => sanitizeTableRequest({ cafeId, table: 0, type: "order" }));
  assert.throws(() => sanitizeTableRequest({ cafeId, table: 10000, type: "order" }));
  assert.throws(() => sanitizeTableRequest({ cafeId, table: 1, type: "hack" }));
});

test("schema enforces RLS, column grants, immutability and input caps", () => {
  const sql = read("supabase/schema.sql");
  for (const table of ["profiles", "cafes", "categories", "menu_items", "table_requests"]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(sql, new RegExp(`alter table public\\.${table} force row level security`));
  }
  // anon must not receive cost / owner_id columns
  const anonGrants = sql.match(/grant [^;]*to anon;/g).join("\n");
  assert.ok(!/\bcost\b/.test(anonGrants), "cost granted to anon");
  assert.ok(!/owner_id/.test(anonGrants), "owner_id granted to anon");
  assert.ok(!/grant select[^;]*table_requests to anon/.test(sql), "anon can read requests");
  assert.match(sql, /tapino_guard_cafe_identity/);
  assert.match(sql, /owner_id and slug are immutable/);
  assert.match(sql, /jsonb_array_length\(items\) <= 50/);
  assert.match(sql, /table_number between 1 and 999/);
  assert.match(sql, /revoke execute on function public\.tapino_owns_cafe/);
});

test("index.html ships CSP and loads the classic bundle (no inline script)", () => {
  const html = read("index.html");
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /script-src 'self'/);
  assert.match(html, /object-src 'none'/);
  assert.match(html, /name="referrer"/);
  assert.ok(!/http-equiv="X-Content-Type-Options"/.test(html), "useless meta removed; real header documented in docs/deploy.md");
  assert.match(html, /src="js\/bundle\.js"/);
  assert.ok(!/onclick=/.test(html));
  const bundle = read("js/bundle.js");
  assert.ok(!/^import /m.test(bundle) && !/^export /m.test(bundle));
  assert.ok(!/onclick=/.test(bundle));
});

test("no real secrets anywhere in the repo", () => {
  const skip = new Set([".git", "node_modules"]);
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    if (skip.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
  const textFiles = walk(root).filter((f) => /\.(js|mjs|md|html|css|sql|json|svg|yml|yaml)$/.test(f));
  for (const file of textFiles) {
    const content = readFileSync(file, "utf8");
    assert.ok(!/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(content), `JWT-like secret in ${file}`);
    assert.ok(!/service_role\s*[:=]\s*["'][^"']+["']/.test(content), `service_role value in ${file}`);
    assert.ok(!/-----BEGIN (RSA |EC )?PRIVATE KEY-----/.test(content), `private key in ${file}`);
  }
});
