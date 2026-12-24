<div dir="rtl">

# راهنمای دیپلوی و هدرهای امنیتی

## دامنه و og:image

در `index.html` متای `og:image` به‌صورت URL مطلق تنظیم شده است:

```text
https://herapn.github.io/tapino/assets/tapino-github-banner.png
```

اگر روی دامنه خودت منتشر می‌کنی، فقط بخش پایه (base URL) را با دامنه‌ات عوض کن؛
مثلاً `https://menu.example.com/assets/tapino-github-banner.png`.
فایل PNG بنر در `assets/tapino-github-banner.png` است (نسخه SVG هم کنارش هست).

## هدرهای HTTP واقعی

GitHub Pages هدر سفارشی نمی‌دهد؛ برای همین CSP در `index.html` به‌صورت متا آمده است.
متای `X-Content-Type-Options` عمداً حذف شده، چون مرورگرها آن را به‌صورت متا نادیده
می‌گیرند و حس امنیت کاذب می‌دهد. اگر روی میزبان/دامنه اختصاصی (Nginx، Cloudflare،
Netlify، Vercel و…) منتشر می‌کنی، این هدرها را سمت سرور تنظیم کن:

```http
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' https://cdn.jsdelivr.net 'unsafe-inline'; font-src 'self' https://cdn.jsdelivr.net data:; img-src 'self' data:; connect-src 'self' https://*.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

- `frame-ancestors 'none'` فقط در هدر واقعی کار می‌کند، نه متا.
- اگر دامنه Supabase اختصاصی داری، در `connect-src` همان دامنه را جایگزین `https://*.supabase.co` کن.
- سرور توسعه محلی (`npm start`، فایل `scripts/serve.mjs`) خودش `nosniff` می‌فرستد.

</div>
