import { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";
import { StoreContext } from "./StoreContext.jsx";
import { CATEGORY_AR, LEGAL, fallbackProducts } from "./data.js";
import {
  API_URL, DEFAULT_AVATAR, SOCIALS, api, hideBrokenAvatar, hideBrokenImage,
  imgFocus, imgSrc, money, parseRoute,
} from "./lib.js";
import Home from "./Home.jsx";
import ProductPage from "./ProductPage.jsx";
import Orders from "./Orders.jsx";
import Account from "./Account.jsx";
import Wishlist from "./Wishlist.jsx";
import Admin from "./Admin.jsx";
import SecurityCenter from "./SecurityCenter.jsx";

const CART_KEY = "VoidlineStudio-cart";
const LANG_KEY = "VoidlineStudio-lang";

function App() {
  /* ───────── الحالة ───────── */
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem(LANG_KEY) === "ar" ? "ar" : "en";
    } catch {
      return "en";
    }
  });
  const t = (en, ar) => (lang === "ar" ? ar : en);

  const [route, setRoute] = useState(() => parseRoute());
  const [toast, setToast] = useState(null);

  const [activeCategory, setActiveCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState("featured");
  const [savedOnly, setSavedOnly] = useState(false);

  const [products, setProducts] = useState(fallbackProducts);
  const [wishlistIds, setWishlistIds] = useState([]);

  const [cart, setCart] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CART_KEY));
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [payment, setPayment] = useState("Visa");
  const [couponCode, setCouponCode] = useState("");
  const [couponInfo, setCouponInfo] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(null);

  const [user, setUser] = useState(null);
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [adminAccess, setAdminAccess] = useState(false);
  const [adminChecked, setAdminChecked] = useState(false);
  const [securityAccess, setSecurityAccess] = useState(false);
  const [securityChecked, setSecurityChecked] = useState(false);
  const [library, setLibrary] = useState(null);
  const [libraryLoading, setLibraryLoading] = useState(false);

  const [legal, setLegal] = useState(null);
  const [online, setOnline] = useState(null);

  /* ───────── أدوات عامة ───────── */
  const notify = useCallback((text, error = false) => {
    setToast({ text, error, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const catLabel = (category) => (lang === "ar" ? CATEGORY_AR[category] || category : category);

  const refreshProducts = useCallback(async () => {
    const r = await api("/api/products");
    if (r.ok && Array.isArray(r.data.products) && r.data.products.length) {
      setProducts(
        r.data.products.map((product) => ({
          ...product,
          features: Array.isArray(product.features) ? product.features : [],
          requirements: Array.isArray(product.requirements) ? product.requirements : [],
        }))
      );
    }
  }, []);

  const loadLibrary = useCallback(async () => {
    setLibraryLoading(true);
    const r = await api("/api/customer/library");
    if (r.ok) setLibrary(r.data);
    setLibraryLoading(false);
  }, []);

  /* ───────── التأثيرات ───────── */
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = "Voidline Studio | Digital Store";
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (route.name !== "home") {
      window.scrollTo(0, 0);
      return;
    }
    const id = window.location.hash.slice(1);
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  }, [route]);

  useEffect(() => {
    api("/api/discord/online").then((r) => setOnline(r.ok ? r.data.presence_count ?? 0 : 0));
    refreshProducts();
    (async () => {
      const r = await api("/api/account");
      setUser(r.data?.loggedIn && r.data.user ? r.data.user : null);
      setAccountLoading(false);
    })();
  }, [refreshProducts]);

  useEffect(() => {
    if (!user) {
      setAdminAccess(false);
      setAdminChecked(!accountLoading);
      setSecurityAccess(false);
      setSecurityChecked(!accountLoading);
      setWishlistIds([]);
      setLibrary(null);
      return;
    }
    setAdminChecked(false);
    setSecurityChecked(false);

    api("/api/admin/access").then((r) => {
      setAdminAccess(Boolean(r.data?.isAdmin));
      setAdminChecked(true);
    });

    api("/api/security/access").then((r) => {
      setSecurityAccess(Boolean(r.ok && r.data?.hasAccess));
      setSecurityChecked(true);
    });
    api("/api/customer/wishlist").then((r) =>
      setWishlistIds(r.ok && Array.isArray(r.data.products) ? r.data.products.map((p) => Number(p.id)) : [])
    );
    loadLibrary();
  }, [user, accountLoading, loadLibrary]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* التخزين غير متاح */
    }
  }, [cart]);

  useEffect(() => {
    function onKey(event) {
      if (event.key !== "Escape") return;
      setCartOpen(false);
      setAccountMenuOpen(false);
      setLegal(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = cartOpen || legal || orderSuccess ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [cartOpen, legal, orderSuccess]);

  /* ───────── بيانات المتجر ───────── */
  const categories = useMemo(
    () => [
      "All",
      "Scripts",
      "Vehicles",
      "Maps",
      "Clothes",
      "Discord",
      "Websites",
      "Services",
      "Files",
    ],
    []
  );
  const categoryCount = (category) =>
    category === "All" ? products.length : products.filter((p) => p.category === category).length;

  const filteredProducts = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const matching = products.filter((product) => {
      const matchesCategory = activeCategory === "All" || product.category === activeCategory;
      const matchesSearch =
        String(product.name || "").toLowerCase().includes(query) ||
        String(product.description || "").toLowerCase().includes(query) ||
        String(product.category || "").toLowerCase().includes(query);
      const matchesSaved = !savedOnly || wishlistIds.includes(Number(product.id));
      return matchesCategory && matchesSearch && matchesSaved;
    });
    return matching.sort((a, b) => {
      if (sortMode === "price-low") return Number(a.price) - Number(b.price);
      if (sortMode === "price-high") return Number(b.price) - Number(a.price);
      if (sortMode === "name") return String(a.name).localeCompare(String(b.name));
      return (
        Number(b.featured || 0) - Number(a.featured || 0) ||
        Number(a.sort_order || 0) - Number(b.sort_order || 0)
      );
    });
  }, [activeCategory, searchQuery, products, sortMode, savedOnly, wishlistIds]);

  const heroProduct = useMemo(() => products.find((p) => p.featured) || products[0], [products]);

  const total = useMemo(() => cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0), [cart]);
  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const discount = couponInfo?.status === "ok" ? Math.min(couponInfo.discount, total) : 0;
  const payable = Math.max(0, total - discount);

  /* ───────── السلة والكوبون ───────── */
  function addToCart(product) {
    setCart((current) => {
      const found = current.find((item) => item.id === product.id);
      if (found) return current.map((item) => (item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item));
      return [...current, { ...product, quantity: 1 }];
    });
    notify(t(`${product.name} added to your cart.`, `تمت إضافة ${product.name} إلى السلة.`));
  }

  function changeQuantity(id, amount) {
    setCart((current) =>
      current
        .map((item) => (item.id === id ? { ...item, quantity: item.quantity + amount } : item))
        .filter((item) => item.quantity > 0)
    );
  }

  useEffect(() => {
    setCouponInfo(null);
  }, [couponCode, cart]);

  async function applyCoupon() {
    const code = couponCode.trim();
    if (!code) return;
    setCouponInfo({ status: "checking" });
    const r = await api("/api/coupons/validate", {
      method: "POST",
      body: { code, items: cart.map(({ id, quantity }) => ({ id, quantity })) },
    });
    if (r.ok && r.data?.valid !== false) {
      setCouponInfo({ status: "ok", discount: Number(r.data.discount || 0) });
    } else if (r.status === 404 || r.status === 0) {
      setCouponInfo({ status: "unknown" });
    } else {
      setCouponInfo({ status: "bad", message: r.data?.message });
    }
  }

  /* ───────── الحساب ───────── */
  const login = () => {
    window.location.href = `${API_URL}/auth/discord`;
  };

  async function logout() {
    const r = await api("/auth/logout", { method: "POST" });
    if (!r.ok) return notify(t("Unable to sign out. Please try again.", "تعذّر تسجيل الخروج. حاول مرة أخرى."), true);
    setUser(null);
    setAccountMenuOpen(false);
    window.location.hash = "#home";
  }

  async function toggleWishlist(product) {
    if (!user) return notify(t("Sign in with Discord to save products.", "سجّل الدخول عبر Discord لحفظ المنتجات."), true);
    const exists = wishlistIds.includes(Number(product.id));
    const r = await api(`/api/customer/wishlist/${product.id}`, { method: exists ? "DELETE" : "POST" });
    if (!r.ok) return notify(r.data?.message || t("Wishlist update failed.", "تعذّر تحديث المفضلة."), true);
    setWishlistIds((current) => (exists ? current.filter((id) => id !== Number(product.id)) : [...current, Number(product.id)]));
  }

  async function checkout() {
    if (checkingOut) return;
    if (!user) return notify(t("Please login with Discord first.", "سجّل الدخول عبر Discord أولاً."), true);
    if (cart.length === 0) return notify(t("Your cart is empty.", "سلتك فارغة."), true);

    setCheckingOut(true);
    const r = await api("/api/orders", {
      method: "POST",
      body: {
        items: cart.map(({ id, name, price, quantity }) => ({ id, name, price, quantity })),
        paymentMethod: payment,
        couponCode: couponCode.trim(),
      },
    });
    setCheckingOut(false);

    if (!r.ok) return notify(r.data?.message || t("Order creation failed.", "فشل إنشاء الطلب."), true);

    setCart([]);
    setCouponCode("");
    setCartOpen(false);
    setOrderSuccess({ orderNumber: r.data.orderNumber, ticketUrl: r.data.ticketUrl || null });
    loadLibrary();
  }

  function pickCategory(category) {
    setActiveCategory(category);
    window.location.hash = "#store";
    if (route.name === "home") requestAnimationFrame(() => document.getElementById("store")?.scrollIntoView({ behavior: "smooth" }));
  }

  function onSearch(value) {
    setSearchQuery(value);
    if (value.trim().length === 1) {
      if (route.name !== "home") window.location.hash = "#store";
      else document.getElementById("store")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  /* ───────── السياق المشترك ───────── */
  const store = {
    lang, t, catLabel, notify,
    user, login, logout, adminAccess, adminChecked, securityAccess, securityChecked,
    products, refreshProducts, heroProduct, categories, categoryCount, filteredProducts,
    activeCategory, setActiveCategory, sortMode, setSortMode, savedOnly, setSavedOnly,
    searchQuery, setSearchQuery,
    wishlistIds, toggleWishlist, addToCart,
    library, libraryLoading, loadLibrary, online,
  };

  const page =
    route.name === "product" ? <ProductPage id={route.param} />
    : route.name === "orders" ? <Orders orderNumber={route.param} />
    : route.name === "account" ? <Account />
    : route.name === "wishlist" ? <Wishlist />
    : route.name === "admin" ? <Admin tab={route.param} />
    : route.name === "security" ? <SecurityCenter />
    : <Home />;

  /* ═════════════════ العرض ═════════════════ */
  return (
    <StoreContext.Provider value={store}>
      <div className="app" dir={lang === "ar" ? "rtl" : "ltr"}>
        <div className="topbar">
          <span>{t("Your order, handled with care", "يتم تجهيز طلبك بعد تأكيد الدفع")}</span>
          <span>{t("Easy ordering through Discord", "اطلب بسهولة عبر ديسكورد")}</span>
          <span>{t("We're here if you need us", "فريقنا موجود لمساعدتك عند الحاجة")}</span>
        </div>

        <div className="navbar-fixed">
          <header className="navbar">
            <a href="#home" className="brand"><img src="/logo-light.png" alt="Voidline Studio" /></a>

            <label className="nav-search">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearch(e.target.value)}
                placeholder={t("Search the store", "ابحث في المتجر")}
                aria-label={t("Search the store", "ابحث في المتجر")}
              />
            </label>

            <div className="nav-actions">
              <button type="button" className="lang-button" onClick={() => setLang(lang === "ar" ? "en" : "ar")} aria-label="Language">
                {lang === "ar" ? "EN" : "عربي"}
              </button>

              <a className="cart-button" href="#/wishlist" aria-label={t("Wishlist", "المفضلة")}>
                <span aria-hidden="true">♡</span>
                <span className="cart-button-text">{t("Wishlist", "المفضلة")}</span>
                {wishlistIds.length > 0 && <span className="cart-count">{wishlistIds.length}</span>}
              </a>

              <button type="button" className="cart-button" onClick={() => setCartOpen(true)} aria-label="Open shopping cart">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 7h12l1 14H5L6 7Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" />
                </svg>
                <span className="cart-button-text">{t("Cart", "السلة")}</span>
                <span className="cart-count">{cartCount}</span>
              </button>

              {accountLoading ? (
                <button type="button" className="discord-button" disabled>{t("Loading...", "جارٍ التحميل...")}</button>
              ) : user ? (
                <div className="account-wrapper">
                  <button type="button" className="account-trigger" onClick={() => setAccountMenuOpen(!accountMenuOpen)} aria-expanded={accountMenuOpen}>
                    <img src={user.avatar || DEFAULT_AVATAR} alt="" onError={hideBrokenAvatar} />
                    <span className="account-trigger-name">{user.username}</span>
                  </button>

                  {accountMenuOpen && (
                    <>
                      <div className="account-backdrop" onClick={() => setAccountMenuOpen(false)} />
                      <div className="account-dropdown" onClick={() => setAccountMenuOpen(false)}>
                        <div className="account-dropdown-header">
                          <img src={user.avatar || DEFAULT_AVATAR} alt="" onError={hideBrokenAvatar} />
                          <div>
                            <strong>{user.username}</strong>
                            <span><i className="status-dot" />{t("Discord Connected", "متصل بديسكورد")}</span>
                          </div>
                        </div>
                        <div className="account-divider" />
                        <a className="account-menu-item" href="#/account">{t("My account", "حسابي")}</a>
                        <a className="account-menu-item" href="#/orders">{t("Order tracking", "تتبّع الطلبات")}</a>
                        <a className="account-menu-item" href="#/wishlist">{t("Wishlist", "المفضلة")}</a>
                        {adminAccess && <a className="account-menu-item" href="#/admin">{t("Admin dashboard", "لوحة الإدارة")}</a>}
                        {securityAccess && <a className="account-menu-item" href="#/security">{t("Security Center", "مركز الحماية")}</a>}
                        <button type="button" className="account-menu-item" onClick={logout}>{t("Sign Out", "تسجيل الخروج")}</button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <button type="button" className="discord-button" onClick={login}>{t("Login with Discord", "تسجيل الدخول عبر ديسكورد")}</button>
              )}
            </div>
          </header>

          <nav className="category-nav" aria-label={t("Store categories", "تصنيفات المتجر")}>
            <div className="category-nav-inner">
              {categories.map((category) => (
                <button type="button" key={category} className={activeCategory === category ? "active" : ""} onClick={() => pickCategory(category)}>
                  {category === "All" ? t("All products", "كل المنتجات") : catLabel(category)}
                </button>
              ))}
              <span className="category-nav-gap" />
              <a href="#/orders">{t("Track order", "تتبّع الطلب")}</a>
            </div>
          </nav>
        </div>

        {page}

        <footer className="footer">
          <div className="footer-grid">
            <div className="footer-brand">
              <img src="/logo-light.png" alt="Voidline Studio" />
              <p>{t("Digital solutions for FiveM and Discord.", "حلول رقمية لمجتمعات FiveM وDiscord.")}</p>
            </div>
            <div>
              <h4>{t("Store", "المتجر")}</h4>
              <ul>
                <li><a href="#store">{t("All products", "كل المنتجات")}</a></li>
                <li><a href="#/wishlist">{t("Wishlist", "المفضلة")}</a></li>
                <li><a href="#/orders">{t("Order tracking", "تتبّع الطلبات")}</a></li>
              </ul>
            </div>
            <div>
              <h4>{t("Policies", "السياسات")}</h4>
              <ul>
                <li><button type="button" onClick={() => setLegal("refund")}>{t("Refund Policy", "سياسة الاسترجاع")}</button></li>
                <li><button type="button" onClick={() => setLegal("terms")}>{t("Terms of Service", "شروط الخدمة")}</button></li>
                <li><button type="button" onClick={() => setLegal("privacy")}>{t("Privacy Policy", "سياسة الخصوصية")}</button></li>
              </ul>
            </div>
            <div>
              <h4>{t("Follow us", "تابعنا")}</h4>
              <ul>
                {SOCIALS.map((item) => (
                  <li key={item.name}><a href={item.url} target="_blank" rel="noopener noreferrer">{item.name}</a></li>
                ))}
              </ul>
            </div>
          </div>
          <div className="footer-bottom">
            <span>{t("© 2026 Voidline Studio. All rights reserved.", "© 2026 Voidline Studio. جميع الحقوق محفوظة.")}</span>
            <span className="pay-badges"><b>Visa</b><b>PayPal</b><b>Apple Pay</b><b>Google Pay</b></span>
          </div>
        </footer>

        {/* السياسات */}
        {legal && (
          <div className="details-overlay" onClick={() => setLegal(null)}>
            <div className="details-modal legal-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={LEGAL[legal].title[lang]}>
              <button className="details-close" type="button" aria-label="Close" onClick={() => setLegal(null)}>×</button>
              <h2>{LEGAL[legal].title[lang]}</h2>
              <ul>{LEGAL[legal].items[lang].map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          </div>
        )}

        {/* السلة */}
        {cartOpen && (
          <div className="drawer-overlay" onClick={() => setCartOpen(false)}>
            <aside className="cart-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t("Your cart", "سلتك")}>
              <div className="drawer-header">
                <div className="cart-heading">
                  <h2>{t("Your cart", "سلتك")}</h2>
                  <p>{cartCount} {t("items", "منتجات")}</p>
                </div>
                <button type="button" className="close-button" onClick={() => setCartOpen(false)} aria-label="Close cart">×</button>
              </div>

              {cart.length === 0 ? (
                <div className="empty-cart">
                  <h3>{t("Your cart is empty", "سلتك فارغة")}</h3>
                  <p>{t("You haven't added anything yet. Take a look around.", "لم تضف أي منتجات بعد. تصفّح المتجر واختر ما يناسبك.")}</p>
                  <a href="#store" className="primary-button" onClick={() => setCartOpen(false)}>{t("Browse products", "تصفّح المنتجات")}</a>
                </div>
              ) : (
                <div className="cart-content-layout">
                  <div>
                    {cart.map((item) => (
                      <div className="cart-item" key={item.id}>
                        <div className="cart-item-icon">
                          <img src={imgSrc(item)} alt="" style={{ objectPosition: imgFocus(item) }} onError={hideBrokenImage} />
                        </div>
                        <div className="cart-item-details">
                          <strong>{item.name}</strong>
                          <span className="cart-item-price">${money(item.price)} USD</span>
                          <div className="quantity-controls">
                            <button type="button" onClick={() => changeQuantity(item.id, -1)} aria-label={`Decrease ${item.name} quantity`}>−</button>
                            <span>{item.quantity}</span>
                            <button type="button" onClick={() => changeQuantity(item.id, 1)} aria-label={`Increase ${item.name} quantity`}>+</button>
                          </div>
                        </div>
                        <strong className="item-total">${money(Number(item.price) * item.quantity)}</strong>
                      </div>
                    ))}
                  </div>

                  <div className="payment-options">
                    <div className="cart-section-heading"><h3>{t("Payment method", "طريقة الدفع")}</h3></div>
                    {["Visa", "PayPal", "Apple Pay", "Google Pay"].map((method) => (
                      <button type="button" key={method} className={payment === method ? "payment-choice selected" : "payment-choice"} onClick={() => setPayment(method)} aria-pressed={payment === method}>
                        <span className="payment-name">{method}</span>
                        <span className="payment-check">{payment === method ? "✓" : ""}</span>
                      </button>
                    ))}
                  </div>

                  <div className="cart-summary">
                    <div className="coupon-checkout-field">
                      <label htmlFor="store-coupon">{t("Discount code", "كود الخصم")}</label>
                      <div className="coupon-row">
                        <input id="store-coupon" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="CODE" maxLength={40} />
                        <button type="button" className="secondary-button" onClick={applyCoupon} disabled={!couponCode.trim() || couponInfo?.status === "checking"}>
                          {t("Apply", "تطبيق")}
                        </button>
                      </div>
                      {couponInfo?.status === "ok" && <small className="coupon-ok">{t("Code applied.", "تم تطبيق الكود.")}</small>}
                      {couponInfo?.status === "bad" && <small className="coupon-bad">{couponInfo.message || t("This code is invalid, expired or does not apply to these products.", "الكود غير صالح أو منتهي أو لا يشمل هذه المنتجات.")}</small>}
                      {couponInfo?.status === "unknown" && <small>{t("The code will be checked when you place the order.", "سيتم التحقق من الكود عند إنشاء الطلب.")}</small>}
                    </div>

                    <div className="summary-row"><span>{t("Subtotal", "المجموع الفرعي")}</span><strong>${money(total)} USD</strong></div>
                    {discount > 0 && <div className="summary-row"><span>{t("Discount", "الخصم")}</span><strong>−${money(discount)}</strong></div>}
                    <div className="grand-total">
                      <div><span>{t("Total", "الإجمالي")}</span></div>
                      <strong>${money(payable)}</strong>
                    </div>

                    <button type="button" className="checkout-button" onClick={checkout} disabled={checkingOut}>
                      {checkingOut ? t("Creating order...", "جارٍ إنشاء الطلب...") : t("Continue to Discord ticket", "المتابعة إلى تذكرة ديسكورد")}
                    </button>
                    <p className="checkout-note">{t("Payment is arranged with our team in your Discord ticket.", "يتم ترتيب الدفع مع فريقنا في تذكرتك على ديسكورد.")}</p>
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}

        {/* بوابة الدخول */}
        {!accountLoading && !user && (
          <div className="site-login-gate">
            <div className="site-login-card">
              <img src="/logo-icon.png" alt="Voidline Studio" />
              <h2>{t("Welcome to Voidline Studio", "مرحباً بك في Voidline Studio")}</h2>
              <p>{t("Sign in to explore the store and manage your orders.", "سجّل الدخول لتصفح المتجر ومتابعة طلباتك.")}</p>
              <button type="button" className="primary-button" onClick={login}>{t("Login with Discord", "تسجيل الدخول عبر Discord")}</button>
            </div>
          </div>
        )}

        {/* نجاح الطلب */}
        {orderSuccess && (
          <div className="order-success-overlay">
            <div className="order-success-modal" role="dialog" aria-modal="true">
              <div className="order-success-icon">✓</div>
              <h2>{t("Your order is ready for the next step", "تم إنشاء طلبك بنجاح")}</h2>
              <p>{t("You can now continue with our team through your Discord ticket.", "يمكنك الآن متابعة طلبك مع فريقنا عبر تذكرة ديسكورد.")}</p>
              <span className="order-number">{t("Order", "طلب")} #{orderSuccess.orderNumber}</span>
              <div className="order-success-actions">
                <a
                  className="order-ticket-button"
                  href={`#/orders/${encodeURIComponent(orderSuccess.orderNumber)}`}
                  onClick={() => setOrderSuccess(null)}
                >
                  {t("Track this order", "تتبّع هذا الطلب")}
                </a>
                {orderSuccess.ticketUrl && (
                  <button type="button" className="order-cancel-button" onClick={() => { window.location.href = orderSuccess.ticketUrl; }}>
                    {t("Go to Discord ticket", "الانتقال إلى تذكرة ديسكورد")}
                  </button>
                )}
                <button type="button" className="order-cancel-button" onClick={() => setOrderSuccess(null)}>{t("Stay on site", "البقاء في الموقع")}</button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className={toast.error ? "toast toast-error" : "toast"} role="status" key={toast.id}>
            {toast.text}
          </div>
        )}
      </div>
    </StoreContext.Provider>
  );
}

export default App;

