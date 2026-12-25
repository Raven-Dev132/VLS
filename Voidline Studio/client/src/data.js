export const CATEGORY_AR = {
  All: "الكل",
  Scripts: "سكربتات",
  Vehicles: "المركبات",
  Maps: "المابات",
  Clothes: "الملابس",
  Discord: "الديسكورد",
  Websites: "المواقع",
  Services: "الخدمات",
  Files: "الملفات",
};

export const LEGAL = {
  refund: {
    title: { en: "Refund Policy", ar: "سياسة الاسترجاع" },
    items: {
      en: [
        "Because products are digital, refunds are reviewed case by case.",
        "Open a ticket on Discord within 7 days of delivery and describe the issue.",
        "If a product does not work as described, we will fix it or refund you.",
        "Custom work that has already been delivered and approved is not refundable.",
      ],
      ar: [
        "لأن المنتجات رقمية، يتم النظر في طلبات الاسترجاع حسب كل حالة.",
        "افتح تذكرة في ديسكورد خلال 7 أيام من التسليم واشرح المشكلة.",
        "إذا لم يعمل المنتج كما هو موصوف فسنصلحه لك أو نعيد إليك المبلغ.",
        "الأعمال المخصصة التي سُلّمت وتمت الموافقة عليها لا يمكن استرجاعها.",
      ],
    },
  },
  terms: {
    title: { en: "Terms of Service", ar: "شروط الخدمة" },
    items: {
      en: [
        "Products are digital and delivered through Discord after payment is confirmed.",
        "Prices are shown in USD and may change without notice.",
        "Refunds are reviewed case by case. Contact us in your ticket first.",
        "Do not resell or redistribute products unless the listing says you may.",
        "We may refuse service in cases of abuse or fraud.",
      ],
      ar: [
        "المنتجات رقمية وتُسلَّم عبر ديسكورد بعد تأكيد الدفع.",
        "الأسعار بالدولار الأمريكي وقد تتغير دون إشعار.",
        "يتم النظر في طلبات الاسترجاع حسب كل حالة، تواصل معنا في تذكرتك أولاً.",
        "لا يجوز إعادة بيع المنتجات أو توزيعها إلا إذا ذُكر ذلك في صفحة المنتج.",
        "يحق لنا رفض الخدمة في حال الإساءة أو الاحتيال.",
      ],
    },
  },
  privacy: {
    title: { en: "Privacy Policy", ar: "سياسة الخصوصية" },
    items: {
      en: [
        "When you sign in with Discord we receive your username, avatar and Discord ID.",
        "We use this only to create and manage your orders.",
        "We do not sell your data to third parties.",
        "Your cart is saved in your own browser, on your device only.",
        "Contact us on Discord to request deletion of your data.",
      ],
      ar: [
        "عند تسجيل الدخول عبر ديسكورد نستلم اسم المستخدم والصورة ومعرّف ديسكورد.",
        "نستخدم هذه البيانات فقط لإنشاء طلباتك وإدارتها.",
        "لا نبيع بياناتك لأي طرف ثالث.",
        "تُحفظ سلتك في متصفحك على جهازك فقط.",
        "تواصل معنا عبر ديسكورد لطلب حذف بياناتك.",
      ],
    },
  },
};

/* منتجات احتياطية: تظهر فقط إذا تعذّر تحميل الكتالوج من الخادم */
export const fallbackProducts = [
  {
    id: 1,
    name: "VIP Package",
    category: "Scripts",
    description: "Priority perks for dedicated players.",
    details: "Support the server and unlock priority perks.",
    features: ["Priority support", "Special Discord role", "Exclusive perks"],
    price: 15,
    image: "/banner.jpg",
    tag: "Popular",
    featured: 1,
  },
  {
    id: 2,
    name: "Custom Vehicle",
    category: "Vehicles",
    description: "A personalized vehicle for your character.",
    details: "Get a custom vehicle made for your character.",
    features: ["Custom design", "Unique to you", "Fast delivery"],
    price: 15,
    image: "/banner.jpg",
    tag: "New",
  },
  {
    id: 3,
    name: "Extra Character Slot",
    category: "Maps",
    description: "Play more than one character.",
    details: "Add an extra character slot to your account.",
    features: ["Instant activation", "Permanent", "Discord support"],
    price: 15,
    image: "/banner.jpg",
    tag: "Featured",
  },
];
