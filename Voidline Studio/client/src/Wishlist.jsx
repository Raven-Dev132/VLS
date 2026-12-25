import { useStore } from "./StoreContext.jsx";
import { EmptyState, PageHead } from "./Common.jsx";
import ProductCard from "./ProductCard.jsx";

export default function Wishlist() {
  const { t, products, wishlistIds } = useStore();
  const saved = products.filter((product) => wishlistIds.includes(Number(product.id)));

  return (
    <main className="page">
      <PageHead
        title={t("Wishlist", "المفضلة")}
        subtitle={`${saved.length} ${t("saved products", "منتج محفوظ")}`}
      />
      {saved.length === 0 ? (
        <EmptyState
          title={t("Nothing saved yet", "لا توجد منتجات محفوظة")}
          text={t("Tap the heart on any product to save it here.", "اضغط على القلب في أي منتج لحفظه هنا.")}
          href="#store"
          action={t("Browse products", "تصفّح المنتجات")}
        />
      ) : (
        <div className="products-grid">
          {saved.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
}
