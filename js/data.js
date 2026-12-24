// Sample demo data — a fictional Iranian café. Managers replace this with their own menu.
export const SAMPLE_CAFE = {
  name: "کافه تاپینو",
  slug: "tapino-cafe",
  type: "کافه‌رستوران",
  city: "تهران",
  address: "خیابان ولیعصر، بالاتر از پارک ساعی، پلاک ۱۲",
  phone: "۰۲۱-۸۸۷۷۶۶۵۵",
  instagram: "tapino.cafe",
  wifi: "tapino1404",
  hours: { open: "08:00", close: "23:30" },
  serviceRate: 0.1,
  taxRate: 0.1,
  taxOnService: true,
  orderNote: "برای ثبت سفارش، انتخاب‌هات رو به گارسون نشون بده یا از همین صفحه درخواستت رو بفرست.",
};

export const CATEGORIES = ["همه", "قهوه و نوشیدنی گرم", "نوشیدنی سرد", "صبحانه", "غذای اصلی", "کیک و دسر"];

export const SAMPLE_ITEMS = [
  { id: "latte", name: "لاته", category: "قهوه و نوشیدنی گرم", price: 145000, cost: 52000, popularity: 96, available: true, tags: ["پرفروش"], desc: "اسپرسوی دوبل با شیر بخارخورده و فوم لطیف؛ انتخاب همیشگی صبح‌ها.", ingredients: ["اسپرسو", "شیر"], allergens: ["لبنیات"], prepMin: 5, kcal: 180, hue: 32, icon: "cup" },
  { id: "espresso", name: "اسپرسو", category: "قهوه و نوشیدنی گرم", price: 95000, cost: 30000, popularity: 78, available: true, tags: [], desc: "شات غلیظ و خوش‌عطر از دانه تازه‌برشت؛ برای شروع یک روز جدی.", ingredients: ["قهوه عربیکا"], allergens: [], prepMin: 3, kcal: 5, hue: 24, icon: "cup" },
  { id: "cappuccino", name: "کاپوچینو", category: "قهوه و نوشیدنی گرم", price: 140000, cost: 50000, popularity: 84, available: true, tags: [], desc: "تعادل اسپرسو، شیر و فوم غلیظ با کمی پودر کاکائو.", ingredients: ["اسپرسو", "شیر", "کاکائو"], allergens: ["لبنیات"], prepMin: 5, kcal: 150, hue: 28, icon: "cup" },
  { id: "herbal-tea", name: "دمنوش گل‌گاوزبان", category: "قهوه و نوشیدنی گرم", price: 110000, cost: 28000, popularity: 55, available: true, tags: ["گیاهی"], desc: "دمنوش آرام‌بخش سنتی با لیمو عمانی و نبات.", ingredients: ["گل‌گاوزبان", "لیمو عمانی"], allergens: [], prepMin: 8, kcal: 40, hue: 265, icon: "tea" },
  { id: "iced-latte", name: "آیس لاته", category: "نوشیدنی سرد", price: 155000, cost: 56000, popularity: 91, available: true, tags: ["پرفروش"], desc: "اسپرسو روی شیر سرد و یخ؛ خنک، سبک و همیشه جواب می‌ده.", ingredients: ["اسپرسو", "شیر", "یخ"], allergens: ["لبنیات"], prepMin: 4, kcal: 160, hue: 200, icon: "glass" },
  { id: "mojito", name: "موهیتو بدون الکل", category: "نوشیدنی سرد", price: 165000, cost: 48000, popularity: 73, available: true, tags: ["گیاهی", "جدید"], desc: "نعنای تازه، لیموترش و سودا؛ طراوت خالص برای روزهای گرم.", ingredients: ["نعنا", "لیمو", "سودا"], allergens: [], prepMin: 5, kcal: 120, hue: 150, icon: "glass" },
  { id: "orange-juice", name: "آب پرتقال طبیعی", category: "نوشیدنی سرد", price: 150000, cost: 70000, popularity: 62, available: false, tags: ["گیاهی"], desc: "پرتقال تازه همان روز، بدون شکر افزوده.", ingredients: ["پرتقال"], allergens: [], prepMin: 5, kcal: 140, hue: 36, icon: "glass" },
  { id: "iranian-breakfast", name: "صبحانه ایرانی", category: "صبحانه", price: 320000, cost: 150000, popularity: 88, available: true, tags: ["پرفروش", "پیشنهاد سرآشپز"], desc: "نان تازه، پنیر، گردو، عسل، کره، مربا و چای؛ دورهمی‌ترین شروع روز.", ingredients: ["نان", "پنیر", "گردو", "عسل"], allergens: ["گلوتن", "لبنیات", "مغزها"], prepMin: 12, kcal: 720, hue: 42, icon: "plate" },
  { id: "omelette", name: "املت گوجه", category: "صبحانه", price: 210000, cost: 82000, popularity: 80, available: true, tags: ["تند"], desc: "املت خوش‌رنگ با گوجه تازه و فلفل؛ با نان سنگک داغ.", ingredients: ["تخم‌مرغ", "گوجه", "فلفل"], allergens: ["تخم‌مرغ", "گلوتن"], prepMin: 10, kcal: 450, hue: 12, icon: "plate" },
  { id: "pasta-alfredo", name: "پاستا آلفردو", category: "غذای اصلی", price: 460000, cost: 210000, popularity: 93, available: true, tags: ["پرفروش"], desc: "پاستای خامه‌ای با مرغ گریل و پارمزان؛ سیرکننده و محبوب.", ingredients: ["پاستا", "مرغ", "خامه", "پارمزان"], allergens: ["گلوتن", "لبنیات"], prepMin: 18, kcal: 860, hue: 45, icon: "plate" },
  { id: "burger", name: "برگر تاپینو", category: "غذای اصلی", price: 520000, cost: 270000, popularity: 86, available: true, tags: ["پیشنهاد سرآشپز"], desc: "گوشت تازه، پنیر چدار، سس مخصوص و سیب‌زمینی سرخ‌کرده.", ingredients: ["گوشت", "چدار", "نان برگر"], allergens: ["گلوتن", "لبنیات"], prepMin: 16, kcal: 980, hue: 20, icon: "burger" },
  { id: "caesar-salad", name: "سالاد سزار", category: "غذای اصلی", price: 380000, cost: 165000, popularity: 69, available: true, tags: [], desc: "کاهوی تازه، مرغ گریل، کروتان و سس سزار خانگی.", ingredients: ["کاهو", "مرغ", "پارمزان"], allergens: ["گلوتن", "لبنیات", "تخم‌مرغ"], prepMin: 12, kcal: 420, hue: 110, icon: "plate" },
  { id: "chocolate-cake", name: "کیک شکلاتی", category: "کیک و دسر", price: 175000, cost: 62000, popularity: 90, available: true, tags: ["پرفروش"], desc: "کیک مرطوب شکلاتی با گاناش؛ کنار قهوه یک ترکیب برنده است.", ingredients: ["شکلات", "کره", "تخم‌مرغ"], allergens: ["گلوتن", "لبنیات", "تخم‌مرغ"], prepMin: 3, kcal: 480, hue: 18, icon: "cake" },
  { id: "cheesecake", name: "چیزکیک نیویورکی", category: "کیک و دسر", price: 195000, cost: 78000, popularity: 76, available: true, tags: ["جدید"], desc: "چیزکیک لطیف با پایه بیسکویتی و سس توت‌فرنگی.", ingredients: ["پنیر خامه‌ای", "بیسکویت", "توت‌فرنگی"], allergens: ["گلوتن", "لبنیات"], prepMin: 3, kcal: 520, hue: 340, icon: "cake" },
];

/**
 * Addons belong to a cafe and optionally to one category (category: null =
 * every category). In real mode they live in the `addons` table
 * (supabase/schema.sql) with cafe_id + category_id; this is only the demo seed.
 */
export const SAMPLE_ADDONS = [
  { id: "extra-shot", cafeSlug: "tapino-cafe", category: "قهوه و نوشیدنی گرم", categoryIds: ["قهوه و نوشیدنی گرم"], name: "شات اضافه اسپرسو", price: 45000, available: true },
  { id: "oat-milk", cafeSlug: "tapino-cafe", category: "قهوه و نوشیدنی گرم", categoryIds: ["قهوه و نوشیدنی گرم"], name: "شیر جو دوسر", price: 35000, available: true },
  { id: "extra-cheese", cafeSlug: "tapino-cafe", category: "غذای اصلی", categoryIds: ["غذای اصلی"], name: "پنیر اضافه", price: 40000, available: true },
];

/** Addons available for an item: same cafe, available, category match or global. */
export function addonsFor(addons, item, cafeSlug = null) {
  return (Array.isArray(addons) ? addons : []).filter((a) =>
    a && a.available !== false &&
    (!cafeSlug || !a.cafeSlug || a.cafeSlug === cafeSlug) &&
    ((!a.category && !(a.categoryIds || []).length) || a.category === item?.category ||
     (a.categoryIds || []).includes(item?.category) || (a.categoryIds || []).includes(item?.categoryId)));
}
