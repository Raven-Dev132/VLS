import { useStore } from "./StoreContext.jsx";
import { hideBrokenImage, imgFocus, imgSrc, money } from "./lib.js";

/* بطاقة السكربت: صورة، مواصفات سريعة (الإصدار والتوافق)، أبرز المزايا، السعر */
export default function ProductCard({ product }) {
  const { t, catLabel, addToCart, wishlistIds, toggleWishlist } = useStore();
  const saved = wishlistIds.includes(Number(product.id));
  const href = `#/product/${product.id}`;
  const specs = [product.latest_version && `v${product.latest_version}`, product.compatibility].filter(Boolean);

  return (
    <article className="product-card">
      <div className="product-art">
        <a href={href} className="product-art-link" aria-label={product.name}>
          <img
            className="product-image"
            src={imgSrc(product)}
            alt={product.name}
            style={{ objectPosition: imgFocus(product) }}
            onError={hideBrokenImage}
          />
        </a>
        {product.tag && <span className="product-tag">{product.tag}</span>}
        <button
          type="button"
          className={saved ? "wishlist-button is-saved" : "wishlist-button"}
          aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          aria-pressed={saved}
          onClick={() => toggleWishlist(product)}
        >
          {saved ? "♥" : "♡"}
        </button>
      </div>

      <div className="product-info">
        <div className="product-meta">
          <span className="product-category">{catLabel(product.category)}</span>
          {specs.map((spec) => (
            <span className="spec-chip" key={spec}>{spec}</span>
          ))}
        </div>

        <h3><a href={href}>{product.name}</a></h3>
        <p>{product.description}</p>
<div className="product-bottom">
          <div className="price"><strong>${money(product.price)}</strong><span>USD</span></div>
          <div className="product-actions">
            <a className="details-button" href={href}>{t("Details", "التفاصيل")}</a>
            <button type="button" className="add-button" onClick={() => addToCart(product)}>
              {t("Add to cart", "أضف للسلة")}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
