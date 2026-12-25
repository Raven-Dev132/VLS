import { useStore } from "./StoreContext.jsx";
import ProductCard from "./ProductCard.jsx";
import { DISCORD_INVITE, hideBrokenImage, imgFocus, imgSrc, money } from "./lib.js";

export default function Home() {
  const {
    t, user, online, wishlistIds, addToCart, heroProduct, catLabel,
    categories, categoryCount, filteredProducts,
    activeCategory, setActiveCategory, sortMode, setSortMode,
    savedOnly, setSavedOnly, searchQuery, setSearchQuery,
  } = useStore();

  const hasFilters = searchQuery || activeCategory !== "All" || savedOnly;

  return (
    <>
      {/* البانر */}
      <section className="hero" id="home">
        <div className="hero-inner">
          <div className="hero-content">
            <span className="section-label">{t("Voidline Studio Store", "متجر Voidline Studio")}</span>
            <h1>{t("Scripts, bots and systems, ready to install.", "سكربتات وبوتات وأنظمة، جاهزة للتركيب.")}</h1>
            <p>
              {t(
                "Buy FiveM systems, Discord bots and dashboards built by our team. Every purchase comes with a license and a protected download.",
                "اشترِ أنظمة FiveM وبوتات ديسكورد ولوحات تحكم من تطوير فريقنا. كل عملية شراء تأتي مع ترخيص وتنزيل محمي."
              )}
            </p>
            <div className="hero-actions">
              <a href="#store" className="primary-button">{t("Shop now", "تسوّق الآن")}</a>
              <a href="#/orders" className="secondary-button">{t("Track an order", "تتبّع طلبك")}</a>
            </div>
          </div>

          {heroProduct && (
            <aside className="hero-offer">
              <span className="hero-offer-label">{t("Featured product", "منتج مميز")}</span>
              <a href={`#/product/${heroProduct.id}`}>
                <img
                  src={imgSrc(heroProduct)}
                  alt={heroProduct.name}
                  style={{ objectPosition: imgFocus(heroProduct) }}
                  onError={hideBrokenImage}
                />
              </a>
              <div className="hero-offer-body">
                <span className="product-category">{catLabel(heroProduct.category)}</span>
                <h2><a href={`#/product/${heroProduct.id}`}>{heroProduct.name}</a></h2>
                <div className="hero-offer-bottom">
                  <div className="price"><strong>${money(heroProduct.price)}</strong><span>USD</span></div>
                  <button type="button" className="add-button" onClick={() => addToCart(heroProduct)}>
                    {t("Add to cart", "أضف إلى السلة")}
                  </button>
                </div>
              </div>
            </aside>
          )}
        </div>
      </section>

      {/* شريط الثقة */}
      <section className="trust">
        <div>
          <strong>{t("License with every purchase", "ترخيص مع كل عملية شراء")}</strong>
          <p>{t("Your key appears in your account once payment is confirmed.", "يظهر مفتاحك في حسابك بعد تأكيد الدفع.")}</p>
        </div>
        <div>
          <strong>{t("Protected downloads", "تنزيل محمي")}</strong>
          <p>{t("Files are tied to your license and your Discord account.", "الملفات مرتبطة بترخيصك وحساب ديسكورد الخاص بك.")}</p>
        </div>
        <div>
          <strong>{t("Live order tracking", "تتبّع مباشر للطلب")}</strong>
          <p>{t("Follow every order from pending to completed.", "تابع كل طلب من الانتظار حتى الاكتمال.")}</p>
        </div>
        <div>
          <strong>{t("Team support", "دعم من الفريق")}</strong>
          <p>{t("Ask questions in your ticket or in our Discord.", "اسأل في تذكرتك أو في ديسكورد.")}</p>
        </div>
      </section>

      {/* المتجر */}
      <section className="store-section" id="store">
        <div className="section-heading">
          <div>
            <span className="section-label">{t("Store", "المتجر")}</span>
            <h2>{t("All products", "كل المنتجات")}</h2>
          </div>
          <p className="result-count">{filteredProducts.length} {t("products", "منتج")}</p>
        </div>

        <div className="store-layout">
          <aside className="store-filters">
            <div className="filter-group">
              <h3>{t("Categories", "التصنيفات")}</h3>
              <ul>
                {categories.map((category) => (
                  <li key={category}>
                    <button
                      type="button"
                      className={activeCategory === category ? "filter-option active" : "filter-option"}
                      onClick={() => setActiveCategory(category)}
                    >
                      <span>{category === "All" ? t("All products", "كل المنتجات") : catLabel(category)}</span>
                      <small>{categoryCount(category)}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="filter-group">
              <h3>{t("Sort by", "الترتيب")}</h3>
              <select value={sortMode} onChange={(e) => setSortMode(e.target.value)} aria-label={t("Sort products", "ترتيب المنتجات")}>
                <option value="featured">{t("Featured first", "المميزة أولاً")}</option>
                <option value="price-low">{t("Price: low to high", "السعر: الأقل")}</option>
                <option value="price-high">{t("Price: high to low", "السعر: الأعلى")}</option>
                <option value="name">{t("Name", "الاسم")}</option>
              </select>
            </div>

            {user && (
              <div className="filter-group">
                <label className="saved-toggle">
                  <input type="checkbox" checked={savedOnly} onChange={(e) => setSavedOnly(e.target.checked)} />
                  <span>{t("Saved products only", "المنتجات المحفوظة فقط")} ({wishlistIds.length})</span>
                </label>
              </div>
            )}
          </aside>

          <div className="store-results">
            {filteredProducts.length === 0 ? (
              <div className="no-products">
                <h3>{t("No products found", "لا توجد منتجات")}</h3>
                <p>{t("Try another search or category.", "جرّب بحثاً أو تصنيفاً آخر.")}</p>
                {hasFilters && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setSearchQuery("");
                      setActiveCategory("All");
                      setSavedOnly(false);
                    }}
                  >
                    {t("Clear filters", "مسح التصفية")}
                  </button>
                )}
              </div>
            ) : (
              <div className="products-grid">
                {filteredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* آلية الشراء */}
      <section className="how-section" id="how">
        <div className="how-inner">
          <div className="section-heading">
            <div>
              <span className="section-label">{t("Buying", "الشراء")}</span>
              <h2>{t("How buying works", "كيف تتم عملية الشراء")}</h2>
            </div>
          </div>
          <ol className="steps">
            <li>
              <h3>{t("Add to cart", "أضف إلى السلة")}</h3>
              <p>{t("Pick your products and apply a discount code if you have one.", "اختر منتجاتك وأدخل رمز الخصم إن وجد.")}</p>
            </li>
            <li>
              <h3>{t("Open a ticket", "افتح تذكرة")}</h3>
              <p>{t("Checkout creates a private ticket for you on Discord.", "ينشئ إتمام الطلب تذكرة خاصة بك على ديسكورد.")}</p>
            </li>
            <li>
              <h3>{t("Track your order", "تابع طلبك")}</h3>
              <p>{t("Watch the status change from pending to completed.", "شاهد الحالة تتغير من الانتظار إلى الاكتمال.")}</p>
            </li>
            <li>
              <h3>{t("Download", "حمّل منتجك")}</h3>
              <p>{t("Your license and download appear in your account.", "يظهر الترخيص والتنزيل في حسابك.")}</p>
            </li>
          </ol>
        </div>
      </section>

      {/* المجتمع */}
      <section className="community-section" id="community">
        <div className="community-inner">
          <div className="community-copy">
            <span className="section-label">{t("Community", "المجتمع")}</span>
            <h2>{t("Join the Voidline community", "انضم إلى مجتمع Voidline")}</h2>
            <p>{t("Follow updates, get help and see what we are building next.", "تابع التحديثات واحصل على المساعدة وشاهد ما نبنيه بعد ذلك.")}</p>
            <a className="primary-button" href={DISCORD_INVITE} target="_blank" rel="noreferrer">
              {t("Join Discord", "انضم إلى ديسكورد")}
            </a>
          </div>
          <div className="community-panel">
            <img src="/logo-icon.png" alt="" />
            <div className="community-online">
              <i className="status-dot" />
              <strong>{online === null ? "—" : online}</strong>
              <span>{t("members online", "عضو متصل الآن")}</span>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
