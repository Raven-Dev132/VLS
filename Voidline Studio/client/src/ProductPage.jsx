import { useEffect, useState } from "react";
import { useStore } from "./StoreContext.jsx";
import { Breadcrumbs, EmptyState } from "./Common.jsx";
import ProductCard from "./ProductCard.jsx";
import { api, formatDate, hideBrokenImage, imgFocus, imgSrc, money } from "./lib.js";

export default function ProductPage({ id }) {
  const { t, lang, user, products, catLabel, addToCart, wishlistIds, toggleWishlist, notify } = useStore();
  const product = products.find((item) => String(item.id) === String(id));

  const [reviews, setReviews] = useState({ summary: { count: 0, average: null }, reviews: [] });
  const [form, setForm] = useState({ rating: 5, title: "", body: "" });
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    api(`/api/products/${product.id}/reviews`).then((r) => {
      if (!cancelled && r.ok) setReviews(r.data);
    });
    return () => {
      cancelled = true;
    };
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!product) {
    return (
      <main className="page">
        <EmptyState
          title={t("Product not found", "المنتج غير موجود")}
          text={t("It may have been removed from the store.", "ربما أُزيل من المتجر.")}
          href="#store"
          action={t("Back to store", "العودة إلى المتجر")}
        />
      </main>
    );
  }

  const visibleFeatures = (product.features || []).filter((feature) => {
    const text = String(feature)
      .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
      .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
      .toLowerCase();

    return !/(instant\s+activation|permanent|discord\s+support)/i.test(text);
  });
  const saved = wishlistIds.includes(Number(product.id));
  const related = products
    .filter((item) => item.category === product.category && item.id !== product.id)
    .slice(0, 3);

  async function submitReview(event) {
    event.preventDefault();
    if (!user) return notify(t("Please sign in first.", "سجّل الدخول أولاً."), true);
    setSending(true);
    const r = await api(`/api/customer/products/${product.id}/reviews`, { method: "POST", body: form });
    setSending(false);
    if (r.ok) {
      notify(r.data?.message || t("Review submitted.", "تم إرسال التقييم."));
      setForm({ rating: 5, title: "", body: "" });
    } else {
      notify(r.data?.message || t("Could not submit review.", "تعذر إرسال التقييم."), true);
    }
  }

  const specs = [
    [t("Category", "التصنيف"), catLabel(product.category)],
    [t("Latest version", "أحدث إصدار"), product.latest_version ? `v${product.latest_version}` : null],
    [t("Compatibility", "التوافق"), product.compatibility],
    [t("Last update", "آخر تحديث"), product.latest_version_at ? formatDate(product.latest_version_at, lang, false) : null],
    [t("Delivery", "التسليم"), t("License key + protected ZIP download", "مفتاح ترخيص + تنزيل ZIP محمي")],
  ].filter(([, value]) => value);
return (
    <main className="page">
      <Breadcrumbs
        items={[
          { label: t("Store", "المتجر"), href: "#store" },
          { label: catLabel(product.category) },
          { label: product.name },
        ]}
      />

      <section className="product-page">
        <div className="product-gallery">
          <img
            src={imgSrc(product)}
            alt={product.name}
            style={{ objectPosition: imgFocus(product) }}
            onError={hideBrokenImage}
          />
          {product.tag && <span className="product-tag">{product.tag}</span>}
        </div>

        <div className="buy-box">
          <div className="product-meta">
            <span className="product-category">{catLabel(product.category)}</span>
            {product.latest_version && <span className="spec-chip">v{product.latest_version}</span>}
          </div>
          <h1>{product.name}</h1>
          <p className="buy-rating">
            {reviews.summary.average
              ? `★ ${reviews.summary.average} / 5`
              : t("No ratings yet", "لا توجد تقييمات بعد")}{" "}
            <small>({reviews.summary.count || 0})</small>
          </p>
          <p className="details-description">{product.details || product.description}</p>

          <div className="buy-price">
            <div className="price"><strong>${money(product.price)}</strong><span>USD</span></div>
          </div>

          <div className="buy-actions">
            <button type="button" className="primary-button" onClick={() => addToCart(product)}>
              {t("Add to cart", "أضف إلى السلة")}
            </button>
            <button
              type="button"
              className={saved ? "wishlist-button-modal is-saved" : "wishlist-button-modal"}
              onClick={() => toggleWishlist(product)}
              aria-pressed={saved}
            >
              {saved ? "♥" : "♡"} {saved ? t("Saved", "محفوظ") : t("Save", "حفظ")}
            </button>
          </div>

          <ul className="buy-assurances">
            <li>{t("License key after payment is confirmed", "مفتاح ترخيص بعد تأكيد الدفع")}</li>
            <li>{t("Protected download tied to your account", "تنزيل محمي مرتبط بحسابك")}</li>
            <li>{t("Support from the team on Discord", "دعم من الفريق على ديسكورد")}</li>
          </ul>
        </div>
      </section>

      <section className="product-details-grid">
        <div>
          {visibleFeatures.length > 0 && (
            <div className="detail-block">
              <h2>{t("What's included", "ما يتضمنه")}</h2>
              <ul className="details-features">
                {visibleFeatures.map((feature) => (
                  <li key={feature}><span>✓</span>{feature}</li>
                ))}
              </ul>
            </div>
          )}

          {product.requirements?.length > 0 && (
            <div className="detail-block">
              <h2>{t("Requirements", "المتطلبات")}</h2>
              <ul className="details-features">
                {product.requirements.map((item) => (
                  <li key={item}><span>›</span>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {product.latest_changelog && (
            <div className="detail-block">
              <h2>{t("Latest update", "آخر تحديث")}</h2>
              <p className="details-description">{product.latest_changelog}</p>
            </div>
          )}
        </div>

        <aside className="detail-block">
          <h2>{t("Specifications", "المواصفات")}</h2>
          <dl className="spec-table">
            {specs.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </aside>
      </section>

      <section className="detail-block">
        <div className="reviews-heading">
          <h2>{t("Customer reviews", "تقييمات العملاء")}</h2>
        </div>

        <div className="reviews-layout">
          <div className="reviews-list">
            {reviews.reviews.length === 0 && (
              <p className="muted">{t("No reviews yet. Be the first after your purchase.", "لا توجد تقييمات بعد. كن الأول بعد شرائك.")}</p>
            )}
            {reviews.reviews.map((review) => (
              <article className="review-item" key={review.id}>
                <div>
                  <strong>{review.username}</strong>
                  <span>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
                </div>
                {review.title && <b>{review.title}</b>}
                <p>{review.body}</p>
              </article>
            ))}
          </div>

          <form className="review-form" onSubmit={submitReview}>
            <h3>{t("Purchased this product? Leave a review", "اشتريت المنتج؟ شارك تقييمك")}</h3>
            <select aria-label="Rating" value={form.rating} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}>
              {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5 ★</option>)}
            </select>
            <input maxLength={80} placeholder={t("Review title (optional)", "عنوان التقييم (اختياري)")} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <textarea required minLength={10} maxLength={1200} placeholder={t("Share your experience (at least 10 characters)", "اكتب تجربتك (10 أحرف على الأقل)")} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            <button className="secondary-button" type="submit" disabled={sending}>
              {sending ? t("Submitting...", "جارٍ الإرسال...") : t("Submit review", "إرسال التقييم")}
            </button>
            <small>{t("Verified purchasers only. Reviews appear after moderation.", "للمشترين فقط، وتظهر التقييمات بعد مراجعة الإدارة.")}</small>
          </form>
        </div>
      </section>

      {related.length > 0 && (
        <section className="detail-block">
          <h2>{t("More in this category", "المزيد من هذا التصنيف")}</h2>
          <div className="products-grid">
            {related.map((item) => <ProductCard key={item.id} product={item} />)}
          </div>
        </section>
      )}
    </main>
  );
}

