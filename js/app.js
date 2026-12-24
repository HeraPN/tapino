import { faNum, formatPrice, bulkPriceChange, cartTotals, splitBill, filterItems, menuEngineering, isOpenNow, shortCode, validateItem, escapeHtml, sanitizeItems, clampNumber } from "./core.js";
import { SAMPLE_CAFE, SAMPLE_ITEMS, CATEGORIES, SAMPLE_ADDONS, addonsFor } from "./data.js";
import { SUPABASE_CONFIG } from "./config.js";
import { createDataLayer, parseCafeSlug, normalizeSlug, isValidSlug, customerMenuUrl } from "./supabase-client.js";

const db = createDataLayer(SUPABASE_CONFIG);
const IS_REAL = db.isReal;
let adminCafeLoaded = false;
let adminCafeId = null; // cafe the admin state belongs to; public menu never fills it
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
    addons: structuredClone(SAMPLE_ADDONS),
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
if (!Array.isArray(state.addons)) state.addons = structuredClone(SAMPLE_ADDONS);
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
function toast(msg, undoFn = null) {
  const el = $("#toast");
  el.textContent = "";
  const span = document.createElement("span");
  span.textContent = msg;
  el.appendChild(span);
  if (undoFn) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "بازگردانی / Undo";
    btn.onclick = () => { el.classList.remove("show"); undoFn(); };
    el.appendChild(btn);
  }
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), undoFn ? 8000 : 3200);
}

/* Accessible confirm modal for destructive admin actions. Returns a Promise<boolean>. */
function confirmAction({ title, body, confirmLabel = "بله، انجام بده" }) {
  return new Promise((resolve) => {
    let box = $("#confirm-modal");
    if (!box) {
      box = document.createElement("div");
      box.id = "confirm-modal";
      box.className = "modal";
      document.body.appendChild(box);
    }
    box.innerHTML = `<div class="modal-panel" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body">
      <h2 id="confirm-title">${esc(title)}</h2>
      <p class="muted" id="confirm-body">${esc(body)}</p>
      <div class="toolbar" style="justify-content:flex-end;margin-top:18px">
        <button class="btn btn-ghost" id="confirm-cancel" type="button">انصراف</button>
        <button class="btn btn-gold" id="confirm-ok" type="button">${esc(confirmLabel)}</button>
      </div></div>`;
    box.classList.add("open");
    const done = (v) => { box.classList.remove("open"); document.removeEventListener("keydown", onKey); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") done(false); };
    document.addEventListener("keydown", onKey);
    box.onclick = (e) => { if (e.target === box) done(false); };
    $("#confirm-cancel", box).onclick = () => done(false);
    $("#confirm-ok", box).onclick = () => done(true);
    $("#confirm-cancel", box).focus();
  });
}

/* ---------- landing ---------- */
function landingView() {
  return `
  <section class="hero wrap">
    <div class="hero-grid">
      <div class="hero-copy">
        <span class="tag">رایگان و متن‌باز • مخصوص کافه، رستوران و هر مرکزی در ایران</span>
        <h1>منوی هوشمند،<br/>فقط با <span class="gold">یک تپ.</span></h1>
        <p class="lead">مشتری گوشی را به کارت روی میز نزدیک می‌کند و منو همان لحظه باز می‌شود. بدون اسکن QR، بدون نصب برنامه، بدون ثبت‌نام. مدیر هم قیمت و موجودی را هر لحظه عوض می‌کند، بدون چاپ دوباره کارت.</p>
        <div class="hero-cta hero-cta-big">
          <a class="btn btn-gold btn-hero" href="#/admin">🔐 ورود مدیر / پنل مدیر</a>
          <a class="btn btn-glass btn-hero" href="#/menu?table=5">👀 مشاهده منوی نمونه</a>
        </div>
        <ul class="trust-tags" aria-label="مزیت‌های کلیدی">
          <li>رایگان و متن‌باز</li>
          <li>بدون نیاز به اپلیکیشن</li>
          <li>آماده برای NFC و QR</li>
          <li>داده منو مال خودت است</li>
        </ul>
      </div>
      <div class="hero-preview" aria-hidden="true">
        <div class="phone-mock">
          <div class="phone-notch"></div>
          <p class="phone-cafe">کافه تاپینو</p>
          <p class="phone-sub">میز ۵ • منوی امروز</p>
          <div class="phone-item"><span>لاته</span><b>۱۴۵٬۰۰۰ تومان</b></div>
          <div class="phone-item"><span>صبحانه ایرانی</span><b>۳۲۰٬۰۰۰ تومان</b></div>
          <div class="phone-item"><span>کیک شکلاتی</span><b>۱۷۵٬۰۰۰ تومان</b></div>
          <div class="phone-cta">لیست انتخاب</div>
        </div>
        <div class="mini-card">
          <span class="mini-card-icon">${icon("tap")}</span>
          <b>گوشی را اینجا نزدیک کن</b>
          <small>منوی هوشمند، فقط با یک تپ</small>
          <small dir="ltr">tapino.ir/cafe/5</small>
        </div>
      </div>
    </div>
    <div class="mascot-row">
      <img class="mascot" src="assets/tapino-mascot.svg" alt="آدمک تاپینو می‌گوید: منو می‌خوای برای کسب‌وکارت؟ کافه، رستوران یا هر مرکزی، بدون هیچ هزینه‌ای بسپارش به ما!" width="560" height="360" loading="lazy" />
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
    <h2>چرا مدیرها تاپینو را انتخاب می‌کنند؟</h2>
    <p class="lead">چهار دلیلی که از روز اول روی میز کافه‌ات حس می‌شود.</p>
    <div class="grid grid-4">
      <div class="card benefit"><div class="icon">${icon("bolt")}</div><h3>شروع در چند دقیقه</h3><p class="muted">بدون نصب و بدون دانش فنی؛ منوی نمونه آماده است.</p></div>
      <div class="card benefit"><div class="icon">${icon("tap")}</div><h3>تجربه بدون اصطکاک</h3><p class="muted">یک تپ، بدون دوربین، بدون ثبت‌نام مشتری.</p></div>
      <div class="card benefit"><div class="icon">${icon("shield")}</div><h3>داده خصوصی مدیر</h3><p class="muted">هزینه‌ها و درخواست‌ها فقط برای چشم مدیر است.</p></div>
      <div class="card benefit"><div class="icon">${icon("heart")}</div><h3>برای همه مشتری‌ها</h3><p class="muted">متن بزرگ و دکمه درشت، حتی برای مشتری مسن.</p></div>
    </div>
  </section>

  <section class="section wrap feature-rows">
    <div class="feature-row">
      <div><span class="tag">منوی مشتری</span><h2>منویی که در چند ثانیه خوانده می‌شود</h2>
      <p class="muted">جست‌وجو، دسته‌بندی، قیمت شفاف با حق سرویس و مالیات، افزودنی اختیاری و تقسیم صورت‌حساب؛ همه روی گوشی مشتری و بدون نصب برنامه.</p>
      <div class="pill-row" style="justify-content:flex-start"><span class="pill">قیمت نهایی شفاف</span><span class="pill">صدا زدن گارسون</span><span class="pill">حالت متن بزرگ</span></div>
      <div class="hero-cta" style="justify-content:flex-start"><a class="btn btn-gold" href="#/menu?table=5">دیدن منوی نمونه</a></div></div>
      <div class="feature-visual">${icon("cup")}<b>منوی مشتری</b><small>سریع، خوانا، بدون ثبت‌نام</small></div>
    </div>
    <div class="feature-row reverse">
      <div><span class="tag">پنل مدیر و مهندسی منو</span><h2>قیمت و سود، زیر دست خودت</h2>
      <p class="muted">تغییر گروهی قیمت با تورم، «تمام شد» با یک کلیک و مهندسی منو برای شناختن ستاره‌ها و آیتم‌های ضعیف؛ در دیتابیس خصوصی خودت.</p>
      <div class="pill-row" style="justify-content:flex-start"><span class="pill">تغییر گروهی قیمت</span><span class="pill">حاشیه سود خصوصی</span><span class="pill">درخواست‌های میز</span></div>
      <div class="hero-cta" style="justify-content:flex-start"><a class="btn btn-gold" href="#/admin">ورود به پنل مدیر</a></div></div>
      <div class="feature-visual">${icon("chart")}<b>پنل مدیر</b><small>خصوصی، ساده، فارسی</small></div>
    </div>
    <div class="feature-row">
      <div><span class="tag">طراح کارت میز NFC</span><h2>کارتی که بخشی از دکور کافه است</h2>
      <p class="muted">قالب هماهنگ با برند، خروجی چاپ دسته‌ای برای همه میزها و کد بررسی ضد کارت جعلی؛ لینک کوتاه پشتیبان برای گوشی بدون NFC.</p>
      <div class="pill-row" style="justify-content:flex-start"><span class="pill">قالب‌های آماده</span><span class="pill">چاپ دسته‌ای</span><span class="pill">ضد کارت جعلی</span></div>
      <div class="hero-cta" style="justify-content:flex-start"><a class="btn btn-gold" href="#/designer">طراحی کارت میز</a></div></div>
      <div class="feature-visual">${icon("card")}<b>کارت میز</b><small>شیک، مقاوم، قابل چاپ</small></div>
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
    <div class="final-cta">
      <h2>منوی کسب‌وکارت را همین امروز هوشمند کن</h2>
      <p class="muted">رایگان شروع کن، بدون نصب و بدون اشتراک؛ هر وقت آماده بودی کارت NFC را روی میز بگذار.</p>
      <div class="hero-cta"><a class="btn btn-gold btn-hero" href="#/admin">شروع رایگان با پنل مدیر</a><a class="btn btn-glass" href="#/guide">راهنمای NFC و چاپ</a></div>
    </div>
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
    ${addonsFor(state.addons, item, state.cafe.slug).map((a) => `<label class="checkrow"><input type="checkbox" class="addon" value="${esc(a.id)}"/> ${esc(a.name)} <span class="muted">+${formatPrice(a.price)}</span></label>`).join("") || '<p class="muted">افزودنی‌ای برای این آیتم تعریف نشده است.</p>'}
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
    const addons = $$(".addon:checked", panel).map((c) => state.addons.find((a) => a.id === c.value)).filter(Boolean);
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
  const updSplit = () => {
    const sp = splitBill(t.total, Number($("#split-n", panel).value));
    $("#split-out", panel).textContent = `سهم هر نفر ${formatPrice(sp.perPerson)}` +
      (sp.difference ? ` (به‌خاطر گرد کردن به هزار تومان، مجموع ${formatPrice(sp.difference)} بیشتر می‌شود)` : "");
  };
  $("#split-n", panel).oninput = updSplit; updSplit();
  $$("[data-remove]", panel).forEach((b) => b.onclick = () => {
    state.cart = state.cart.filter((l) => l.key !== b.dataset.remove); save();
    renderItems(); renderCartBar(); openCart();
  });
  const cooldownUntil = {};
  const request = async (type, msg, btn = null) => {
    if (Date.now() < (cooldownUntil[type] || 0)) { toast("درخواست شما به‌تازگی ثبت شده، لطفاً چند لحظه صبر کنید."); return; }
    cooldownUntil[type] = Date.now() + 15000;
    if (btn) { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 15000); }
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
  $("#call-waiter", panel).onclick = (e) => request("waiter", "گارسون صدا زده شد؛ چند لحظه صبر کن", e.currentTarget);
  $("#call-bill", panel).onclick = (e) => request("bill", "درخواست صورت‌حساب ثبت شد", e.currentTarget);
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
  let searchTimer;
  $("#search").oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { menuUI.query = e.target.value; renderItems(); }, 180);
  };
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
  $("#large-btn").onclick = () => document.documentElement.classList.toggle("large-text");
  $("#theme-btn").onclick = () => {
    const root = document.documentElement;
    const light = root.dataset.theme !== "light";
    root.dataset.theme = light ? "light" : "dark";
    root.classList.toggle("light", light);
  };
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
  $$("[data-edit]").forEach((input) => input.oninput = () => {
    const item = state.items.find((i) => i.id === input.dataset.id);
    if (!item) return;
    const price = input.dataset.edit === "price" ? Number(input.value) : item.price;
    const cost = input.dataset.edit === "cost" ? Number(input.value) : item.cost;
    input.title = cost > price ? "هشدار: حاشیه سود منفی" : "";
    input.style.borderColor = cost > price ? "var(--status-warning)" : "";
  });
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
    const item = state.items.find((i) => i.id === b.dataset.del);
    if (!await confirmAction({ title: "حذف آیتم از منو؟", body: `«${item?.name || "این آیتم"}» برای همیشه از منو حذف می‌شود.`, confirmLabel: "حذف کن" })) return;
    try { if (IS_REAL) await db.deleteItem(b.dataset.del); }
    catch (err) { toast(err.message); return; }
    const snapshot = structuredClone(state.items);
    state.items = state.items.filter((i) => i.id !== b.dataset.del); save(); route();
    toast("آیتم حذف شد", async () => {
      state.items = snapshot; save();
      if (IS_REAL && item) { try { await persistItem({ ...item, id: "new" }); } catch { /* toast below */ } }
      route();
    });
  });
  $("#bulk-apply").onclick = async () => {
    if (!await confirmAction({ title: "قیمت همه آیتم‌ها عوض شود؟", body: "تغییر گروهی قیمت روی منوی مشتری اعمال می‌شود و برگشت خودکار ندارد؛ قبلش خروجی JSON بگیر.", confirmLabel: "اعمال کن" })) return;
    const bulkSnapshot = structuredClone(state.items);
    state.items = bulkPriceChange(state.items, {
      mode: $("#bulk-mode").value,
      value: Number($("#bulk-value").value) || 0,
      roundStep: Number($("#bulk-round").value),
      category: $("#bulk-cat").value || null,
    });
    save();
    try { if (IS_REAL) { for (const item of state.items) await persistItem(item); } }
    catch (err) { toast(err.message); return; }
    toast("قیمت‌ها به‌روز شدند", async () => {
      state.items = bulkSnapshot; save();
      if (IS_REAL) { for (const item of state.items) { try { await persistItem(item); } catch { break; } } }
      route();
    });
    route();
  };
  $("#add-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const item = {
      id: "item-" + Date.now(), name: f.get("name"), category: f.get("category"),
      desc: f.get("desc") || "", price: Number(f.get("price")), cost: Number(f.get("cost")) || 0,
      popularity: 50, available: true, tags: ["جدید"], ingredients: [], allergens: [], prepMin: 5, kcal: 0, hue: 35, icon: "plate",
    };
    const problems = validateItem(item);
    const errors = problems.filter((m) => !m.startsWith("هشدار:"));
    const warnings = problems.filter((m) => m.startsWith("هشدار:"));
    if (errors.length) { toast(errors[0]); return; }
    if (warnings.length) toast(warnings[0]);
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
      // Imported JSON is untrusted: sanitize types, lengths and ids (XSS guard).
      const items = sanitizeItems(data.items);
      if (!items.length) { toast("در فایل آیتم معتبری پیدا نشد"); return; }
      if (!await confirmAction({ title: "منوی فعلی با فایل جایگزین شود؟", body: `${faNum(items.length)} آیتم از فایل وارد می‌شود و منوی فعلی بازنویسی می‌شود.`, confirmLabel: "جایگزین کن" })) return;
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
  $("#reset-btn").onclick = async () => {
    if (!await confirmAction({ title: "دمو بازنشانی شود؟", body: "همه تغییرهای دمو روی این دستگاه پاک و داده نمونه برمی‌گردد.", confirmLabel: "بازنشانی کن" })) return;
    state = seed(); save(); toast("دمو بازنشانی شد"); route();
  };
  $("#cafe-save").onclick = async () => {
    state.cafe.name = $("#cafe-name").value.trim() || state.cafe.name;
    state.cafe.wifi = $("#cafe-wifi").value.trim();
    save();
    try { if (IS_REAL) state.cafe = await db.saveCafe(state.cafe); toast("مشخصات کافه ذخیره شد"); }
    catch (err) { toast(err.message); }
  };
  if (IS_REAL) {
    $("#logout-btn").onclick = async () => { await db.signOut(); adminCafeLoaded = false; adminCafeId = null; location.hash = "#/login"; route(); };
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
      state.items = []; state.categories = []; state.requests = []; state.addons = [];
      adminCafeLoaded = true;
      adminCafeId = state.cafe.id;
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
        state.addons = data.addons || [];
        state.cart = [];
        publicCafeId = data.cafe.id;
        // Public menu state must never leak into the admin panel.
        adminCafeLoaded = false;
        adminCafeId = null;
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
        // Guard: no session → no admin panel in real mode.
        render(loginView(), bindLogin);
        return;
      }
      if (IS_REAL && (!adminCafeLoaded || state.cafe.id !== adminCafeId)) {
        render(`<section class="wrap section"><p class="muted">در حال بارگذاری کافه تو…</p></section>`);
        const cafe = await db.getMyCafe();
        if (!cafe) { render(createCafeView(), bindCreateCafe); return; }
        state.cafe = cafe;
        const data = await db.listMyItems(cafe.id);
        state.categories = data.categories;
        state.items = data.items;
        state.addons = await db.listAddons(cafe.id);
        state.requests = await db.listMyRequests(cafe.id);
        state.cart = [];
        publicCafeId = null;
        adminCafeLoaded = true;
        adminCafeId = cafe.id;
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
/* Mobile hamburger nav: aria-expanded, Escape to close, close on navigation. */
(function bindMobileNav() {
  const btn = $("#nav-toggle");
  const nav = $("#topnav");
  if (!btn || !nav) return;
  const setOpen = (open) => {
    btn.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("open", open);
  };
  btn.onclick = () => setOpen(btn.getAttribute("aria-expanded") !== "true");
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("open")) { setOpen(false); btn.focus(); }
  });
})();

window.addEventListener("hashchange", route);
route();
