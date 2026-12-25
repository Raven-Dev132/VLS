import { useCallback, useEffect, useMemo, useState } from "react";
import { useStore } from "./StoreContext.jsx";
import { EmptyState, PageHead, StatusBadge } from "./Common.jsx";
import {
  API_URL, STATUS_KEYS, STATUS_LABELS, api, formatDate, money, statusKey,
} from "./lib.js";

const TABS = [
  ["overview", "Overview", "نظرة عامة"],
  ["orders", "Orders", "الطلبات"],
  ["products", "Products", "المنتجات"],
  ["customers", "Customers", "العملاء"],
  ["coupons", "Coupons", "الكوبونات"],
  ["reviews", "Reviews", "التقييمات"],
];

const EMPTY_COUPON = {
  code: "", discountType: "percent", discountValue: "10",
  usageLimit: "", expiresAt: "", productIds: [],
};
const EMPTY_PRODUCT = { name: "", category: "FiveM Scripts", description: "", image: "", price: "15" };

export default function Admin({ tab }) {
  const { t, lang, adminAccess, adminChecked, notify, refreshProducts } = useStore();
  const active = TABS.some(([key]) => key === tab) ? tab : "overview";

  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [coupons, setCoupons] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [customersApi, setCustomersApi] = useState(null);

  const [orderFilter, setOrderFilter] = useState("all");
  const [customerQuery, setCustomerQuery] = useState("");
  const [edit, setEdit] = useState(null);
  const [newProduct, setNewProduct] = useState(EMPTY_PRODUCT);
  const [newCoupon, setNewCoupon] = useState(EMPTY_COUPON);
  const [upload, setUpload] = useState({ productId: "", version: "1.0.0", changelog: "", file: null });

  const load = useCallback(async () => {
    setLoading(true);
    const [o, p, a, c, r, cu] = await Promise.all([
      api("/api/admin/orders"),
      api("/api/admin/products"),
      api("/api/admin/analytics"),
      api("/api/admin/coupons"),
      api("/api/admin/reviews?status=pending"),
      api("/api/admin/customers"),
    ]);
    if ([o, p, a].some((x) => x.status === 401 || x.status === 403)) {
      setDenied(true);
      setLoading(false);
      return;
    }
    setOrders(o.data.orders || []);
    setProducts(p.data.products || []);
    setAnalytics(a.ok ? a.data : null);
    setCoupons(c.data.coupons || []);
    setReviews(r.data.reviews || []);
    setCustomersApi(cu.ok && Array.isArray(cu.data.customers) ? cu.data.customers : null);
    setUpload((current) => ({ ...current, productId: current.productId || String(p.data.products?.[0]?.id || "") }));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (adminAccess) load();
  }, [adminAccess, load]);

  /* تنفيذ إجراء ثم إعادة التحميل */
  async function run(fn, okMessage) {
    const r = await fn();
    if (r.ok) {
      notify(okMessage);
      await load();
      refreshProducts();
    } else {
      notify(
        r.data?.message ||
          (r.status === 404
            ? t("This action needs a new server endpoint.", "هذا الإجراء يحتاج endpoint جديد في الخادم.")
            : t("Action failed.", "فشل الإجراء.")),
        true
      );
    }
    return r;
  }

  /* ───── بيانات مشتقة ───── */
  const statusCounts = useMemo(() => {
    const result = {};
    STATUS_KEYS.forEach((key) => (result[key] = orders.filter((o) => statusKey(o.status) === key).length));
    return result;
  }, [orders]);

  const topProducts = useMemo(() => {
    const map = {};
    orders
      .filter((o) => statusKey(o.status) === "completed")
      .forEach((o) => (o.items || []).forEach((i) => (map[i.name] = (map[i.name] || 0) + Number(i.quantity || 1))));
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [orders]);

  const customers = useMemo(() => {
    if (customersApi) return customersApi;
    const map = new Map();
    orders.forEach((o) => {
      if (!o.discord_id) return;
      const c = map.get(o.discord_id) || {
        discord_id: o.discord_id, username: o.username || o.discord_username || "",
        orders_count: 0, total_spent: 0, last_order_at: null,
      };
      c.orders_count += 1;
      if (statusKey(o.status) === "completed") c.total_spent += Number(o.total || 0);
      if (!c.last_order_at || new Date(o.created_at) > new Date(c.last_order_at)) c.last_order_at = o.created_at;
      map.set(o.discord_id, c);
    });
    return [...map.values()];
  }, [customersApi, orders]);

  const shownCustomers = customers.filter((c) => {
    const q = customerQuery.trim().toLowerCase();
    return !q || `${c.username} ${c.discord_id}`.toLowerCase().includes(q);
  });
  const shownOrders = orders.filter((o) => orderFilter === "all" || statusKey(o.status) === orderFilter);
  const maxStatus = Math.max(1, ...Object.values(statusCounts));

  /* ───── إجراءات ───── */
  const setOrderStatus = (order, status) =>
    run(
      () => api(`/api/admin/orders/${encodeURIComponent(order.order_number)}/status`, { method: "PATCH", body: { status } }),
      t("Order status updated.", "تم تحديث حالة الطلب.")
    );

  const confirmPayment = (order) => {
    if (!window.confirm(t(`Confirm payment received for ${order.order_number}?`, `هل تحققت من استلام الدفع للطلب ${order.order_number}؟`))) return;
    run(
      () => api(`/api/admin/orders/${encodeURIComponent(order.order_number)}/confirm-payment`, {
        method: "POST", body: { note: "Confirmed by administrator after manual verification" },
      }),
      t("Payment confirmed and licenses created.", "تم تأكيد الدفع وإنشاء التراخيص.")
    );
  };

  const createProduct = (e) => {
    e.preventDefault();
    run(() => api("/api/admin/products", { method: "POST", body: { ...newProduct, price: Number(newProduct.price) } }), t("Product added.", "تمت إضافة المنتج."))
      .then((r) => r.ok && setNewProduct(EMPTY_PRODUCT));
  };

  const saveProduct = (e) => {
    e.preventDefault();
    run(
      () => api(`/api/admin/products/${edit.id}`, {
        method: "PATCH",
        body: { name: edit.name, category: edit.category, description: edit.description, image: edit.image_url ?? "", price: Number(edit.price) },
      }),
      t("Product updated.", "تم تحديث المنتج.")
    ).then((r) => r.ok && setEdit(null));
  };

  const hideProduct = (product) => {
    if (!window.confirm(t(`Hide ${product.name} from the store?`, `إخفاء ${product.name} من المتجر؟`))) return;
    run(() => api(`/api/admin/products/${product.id}`, { method: "DELETE" }), t("Product hidden.", "تم إخفاء المنتج."));
  };

  const showProduct = (product) =>
    run(() => api(`/api/admin/products/${product.id}`, { method: "PATCH", body: { active: true } }), t("Product visible again.", "ظهر المنتج مجدداً."));

  async function uploadVersion(e) {
    e.preventDefault();
    if (!upload.file || !upload.productId) return notify(t("Choose a product and a ZIP file.", "اختر المنتج وملف ZIP."), true);
    try {
      const response = await fetch(`${API_URL}/api/admin/products/${upload.productId}/versions`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/zip",
          "X-File-Name": encodeURIComponent(upload.file.name),
          "X-Version": upload.version,
          "X-Changelog": upload.changelog,
        },
        body: upload.file,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Upload failed");
      notify(t(`Version ${data.version} uploaded.`, `تم رفع الإصدار ${data.version}.`));
      setUpload({ ...upload, file: null, changelog: "" });
      load();
      refreshProducts();
    } catch (error) {
      notify(error.message, true);
    }
  }

  const createCoupon = (e) => {
    e.preventDefault();
    run(
      () => api("/api/admin/coupons", {
        method: "POST",
        body: {
          code: newCoupon.code.trim().toUpperCase(),
          discountType: newCoupon.discountType,
          discountValue: Number(newCoupon.discountValue),
          usageLimit: newCoupon.usageLimit || null,
          expiresAt: newCoupon.expiresAt ? new Date(`${newCoupon.expiresAt}T23:59:59`).toISOString() : null,
          productIds: newCoupon.productIds,
        },
      }),
      t("Coupon created.", "تم إنشاء الكوبون.")
    ).then((r) => r.ok && setNewCoupon(EMPTY_COUPON));
  };

  const toggleCoupon = (coupon) =>
    run(() => api(`/api/admin/coupons/${coupon.id}`, { method: "PATCH", body: { active: !coupon.active } }), t("Coupon updated.", "تم تحديث الكوبون."));

  const moderate = (review, status) =>
    run(() => api(`/api/admin/reviews/${review.id}`, { method: "PATCH", body: { status } }), t("Review updated.", "تم تحديث التقييم."));

  const toggleCustomer = (customer) =>
    run(
      () => api(`/api/admin/customers/${encodeURIComponent(customer.discord_id)}`, {
        method: "PATCH", body: { status: customer.status === "blocked" ? "active" : "blocked" },
      }),
      t("Customer updated.", "تم تحديث العميل.")
    );

  const pickCouponProduct = (id) =>
    setNewCoupon((c) => ({
      ...c,
      productIds: c.productIds.includes(id) ? c.productIds.filter((x) => x !== id) : [...c.productIds, id],
    }));

  /* ───── حماية ───── */
  if (!adminChecked) return <main className="page"><p className="muted">{t("Checking access...", "جارٍ التحقق من الصلاحية...")}</p></main>;
  if (!adminAccess || denied) {
    return (
      <main className="page">
        <EmptyState
          title={t("Administrator role required", "تتطلب صلاحية الإدارة")}
          text={t("Your Discord account does not have access to this page.", "حساب ديسكورد الخاص بك لا يملك صلاحية لهذه الصفحة.")}
          href="#home"
          action={t("Back to store", "العودة إلى المتجر")}
        />
      </main>
    );
  }

  const couponProducts = (coupon) => {
    const ids = coupon.product_ids ?? coupon.productIds ?? [];
    if (!ids.length) return t("All products", "كل المنتجات");
    return ids.map((id) => products.find((p) => Number(p.id) === Number(id))?.name || `#${id}`).join("، ");
  };
  const couponExpiry = (coupon) => coupon.expires_at ?? coupon.expiresAt ?? null;

  return (
    <main className="page">
      <PageHead title={t("Store administration", "لوحة إدارة المتجر")} subtitle={t("Orders, products, customers and discounts.", "الطلبات والمنتجات والعملاء والخصومات.")}>
        <button type="button" className="secondary-button" onClick={load} disabled={loading}>
          {loading ? t("Refreshing...", "جارٍ التحديث...") : t("Refresh", "تحديث")}
        </button>
      </PageHead>

      <div className="admin-layout">
        <nav className="admin-tabs" aria-label="Admin sections">
          {TABS.map(([key, en, ar]) => (
            <a key={key} href={`#/admin/${key}`} className={active === key ? "active" : ""}>
              {lang === "ar" ? ar : en}
              {key === "orders" && statusCounts.pending > 0 && <b>{statusCounts.pending}</b>}
              {key === "reviews" && reviews.length > 0 && <b>{reviews.length}</b>}
            </a>
          ))}
        </nav>

        <div className="admin-content">
          {/* ───── نظرة عامة ───── */}
          {active === "overview" && (
            <>
              <div className="stat-grid">
                <div><small>{t("Total orders", "كل الطلبات")}</small><strong>{analytics?.totals?.orders ?? orders.length}</strong></div>
                <div><small>{t("Pending", "قيد الانتظار")}</small><strong>{statusCounts.pending}</strong></div>
                <div><small>{t("Completed orders", "الطلبات المكتملة")}</small><strong>{analytics?.paid?.orders ?? statusCounts.completed}</strong></div>
                <div><small>{t("Confirmed sales", "المبيعات المؤكدة")}</small><strong>${money(analytics?.paid?.revenue)}</strong></div>
                <div><small>{t("Customers", "العملاء")}</small><strong>{analytics?.customers ?? customers.length}</strong></div>
                <div><small>{t("Licenses", "التراخيص")}</small><strong>{analytics?.licenses ?? "—"}</strong></div>
              </div>

              <div className="admin-two">
                <section className="detail-block">
                  <h3>{t("Orders by status", "الطلبات حسب الحالة")}</h3>
                  <ul className="bar-list">
                    {STATUS_KEYS.map((key) => (
                      <li key={key}>
                        <span>{STATUS_LABELS[key][lang === "ar" ? 1 : 0]}</span>
                        <div className="bar"><i className={`bar-${key}`} style={{ width: `${(statusCounts[key] / maxStatus) * 100}%` }} /></div>
                        <b>{statusCounts[key]}</b>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="detail-block">
                  <h3>{t("Top products", "الأكثر مبيعاً")}</h3>
                  {topProducts.length === 0 ? (
                    <p className="muted">{t("No completed sales yet.", "لا توجد مبيعات مكتملة بعد.")}</p>
                  ) : (
                    <ul className="bar-list">
                      {topProducts.map(([name, qty]) => (
                        <li key={name}><span>{name}</span><div className="bar"><i className="bar-completed" style={{ width: `${(qty / topProducts[0][1]) * 100}%` }} /></div><b>{qty}</b></li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <section className="detail-block">
                <div className="reviews-heading">
                  <h3>{t("Latest orders", "آخر الطلبات")}</h3>
                  <a className="details-button" href="#/admin/orders">{t("Manage orders", "إدارة الطلبات")}</a>
                </div>
                <div className="order-list">
                  {orders.slice(0, 5).map((order) => (
                    <div className="order-row static" key={order.order_number}>
                      <div className="order-row-main"><strong>#{order.order_number}</strong><small>{formatDate(order.created_at, lang)}</small></div>
                      <p className="order-row-items">{(order.items || []).map((i) => `${i.name} × ${i.quantity}`).join("، ")}</p>
                      <strong className="order-row-total">${money(order.total)}</strong>
                      <StatusBadge status={order.status} />
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* ───── الطلبات ───── */}
          {active === "orders" && (
            <section className="detail-block">
              <div className="chip-row">
                {["all", ...STATUS_KEYS].map((key) => (
                  <button type="button" key={key} className={orderFilter === key ? "category active" : "category"} onClick={() => setOrderFilter(key)}>
                    {key === "all" ? t("All", "الكل") : STATUS_LABELS[key][lang === "ar" ? 1 : 0]} ({key === "all" ? orders.length : statusCounts[key]})
                  </button>
                ))}
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t("Order", "الطلب")}</th><th>{t("Customer", "العميل")}</th><th>{t("Date", "التاريخ")}</th>
                      <th>{t("Items", "المنتجات")}</th><th>{t("Total", "الإجمالي")}</th><th>{t("Status", "الحالة")}</th><th />
                    </tr>
                  </thead>
                  <tbody>
                    {shownOrders.map((order) => (
                      <tr key={order.order_number}>
                        <td><strong>#{order.order_number}</strong><small>{order.payment_method}</small></td>
                        <td><code>{order.discord_id}</code></td>
                        <td>{formatDate(order.created_at, lang)}</td>
                        <td>{(order.items || []).map((i) => `${i.name} × ${i.quantity}`).join("، ")}</td>
                        <td>${money(order.total)}</td>
                        <td>
                          <select className="status-select" value={statusKey(order.status)} onChange={(e) => setOrderStatus(order, e.target.value)} aria-label={t("Order status", "حالة الطلب")}>
                            {STATUS_KEYS.map((key) => <option key={key} value={key}>{STATUS_LABELS[key][lang === "ar" ? 1 : 0]}</option>)}
                          </select>
                        </td>
                        <td>
                          {["pending", "processing"].includes(statusKey(order.status)) && (
                            <button type="button" className="add-button" onClick={() => confirmPayment(order)}>{t("Confirm payment", "تأكيد الدفع")}</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {shownOrders.length === 0 && <p className="muted">{t("No orders in this status.", "لا توجد طلبات بهذه الحالة.")}</p>}
              </div>
              <p className="admin-warning">{t("Only confirm payment after you verify it was received. Confirmation creates licenses and enables downloads.", "لا تؤكد الدفع إلا بعد التحقق من استلامه. التأكيد ينشئ التراخيص ويتيح التنزيل.")}</p>
            </section>
          )}

          {/* ───── المنتجات ───── */}
          {active === "products" && (
            <>
              <section className="detail-block">
                <h3>{t("Products and prices", "المنتجات والأسعار")}</h3>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>{t("Product", "المنتج")}</th><th>{t("Category", "التصنيف")}</th><th>{t("Price", "السعر")}</th><th>{t("Version", "الإصدار")}</th><th>{t("Visibility", "الظهور")}</th><th /></tr></thead>
                    <tbody>
                      {products.map((product) =>
                        edit?.id === product.id ? (
                          <tr key={product.id} className="editing">
                            <td colSpan={6}>
                              <form className="inline-form" onSubmit={saveProduct}>
                                <input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Name" />
                                <input required value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} placeholder="Category" />
                                <input required type="number" min="0" step="0.01" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} placeholder="Price" />
                                <input value={edit.description || ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} placeholder="Description" />
                                <input value={edit.image_url || ""} onChange={(e) => setEdit({ ...edit, image_url: e.target.value })} placeholder="Image URL (/image/filename.png)" />
                                {edit.image_url && <img src={edit.image_url} alt="Product preview" style={{ width: "90px", height: "70px", objectFit: "contain", borderRadius: "8px" }} />}
                                <button className="add-button" type="submit">{t("Save", "حفظ")}</button>
                                <button className="details-button" type="button" onClick={() => setEdit(null)}>{t("Cancel", "إلغاء")}</button>
                              </form>
                            </td>
                          </tr>
                        ) : (
                          <tr key={product.id}>
                            <td><strong>{product.name}</strong></td>
                            <td>{product.category}</td>
                            <td>${money(product.price)}</td>
                            <td>{product.latest_version ? `v${product.latest_version}` : "—"}</td>
                            <td>{product.active ? t("Visible", "ظاهر") : t("Hidden", "مخفي")}</td>
                            <td className="row-actions">
                              <button type="button" className="details-button" onClick={() => setEdit({ ...product })}>{t("Edit", "تعديل")}</button>
                              {product.active
                                ? <button type="button" className="details-button" onClick={() => hideProduct(product)}>{t("Hide", "إخفاء")}</button>
                                : <button type="button" className="details-button" onClick={() => showProduct(product)}>{t("Show", "إظهار")}</button>}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="admin-two">
                <form className="admin-form-card" onSubmit={createProduct}>
                  <h3>{t("Add product", "إضافة منتج")}</h3>
                  <input required placeholder={t("Product name", "اسم المنتج")} value={newProduct.name} onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })} />
                  <input required placeholder={t("Category", "التصنيف")} value={newProduct.category} onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })} />
                  <input placeholder={t("Description", "الوصف")} value={newProduct.description} onChange={(e) => setNewProduct({ ...newProduct, description: e.target.value })} />
                  <input required type="number" min="0" step="0.01" placeholder="USD" value={newProduct.price} onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })} />
                  <button className="primary-button" type="submit">{t("Save product", "حفظ المنتج")}</button>
                </form>

                <form className="admin-form-card" onSubmit={uploadVersion}>
                  <h3>{t("Upload ZIP version", "رفع إصدار ZIP")}</h3>
                  <select required value={upload.productId} onChange={(e) => setUpload({ ...upload, productId: e.target.value })}>
                    <option value="">{t("Choose product", "اختر المنتج")}</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <input required value={upload.version} onChange={(e) => setUpload({ ...upload, version: e.target.value })} placeholder="1.0.0" />
                  <input value={upload.changelog} onChange={(e) => setUpload({ ...upload, changelog: e.target.value })} placeholder={t("Changelog", "ملاحظات الإصدار")} />
                  <input required type="file" accept=".zip,application/zip" onChange={(e) => setUpload({ ...upload, file: e.target.files?.[0] || null })} />
                  <small>{t("ZIP only, up to 100MB, stored outside the public web directory.", "ZIP فقط حتى 100MB، ويُحفظ خارج مجلد الويب العام.")}</small>
                  <button className="primary-button" type="submit">{t("Upload version", "رفع الإصدار")}</button>
                </form>
              </div>
            </>
          )}

          {/* ───── العملاء ───── */}
          {active === "customers" && (
            <section className="detail-block">
              <div className="reviews-heading">
                <h3>{t("Customers", "العملاء")} ({customers.length})</h3>
                <input className="inline-search-input" type="search" value={customerQuery} onChange={(e) => setCustomerQuery(e.target.value)} placeholder={t("Search by name or Discord ID", "ابحث بالاسم أو المعرّف")} />
              </div>
              {!customersApi && (
                <p className="admin-warning">{t("Showing customers derived from orders. Add GET /api/admin/customers for full account details and blocking.", "العملاء مستخرجون من الطلبات. أضف GET /api/admin/customers لعرض كامل التفاصيل وتفعيل الحظر.")}</p>
              )}
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>{t("Customer", "العميل")}</th><th>{t("Orders", "الطلبات")}</th><th>{t("Spent", "المشتريات")}</th><th>{t("Last order", "آخر طلب")}</th><th>{t("Status", "الحالة")}</th><th /></tr></thead>
                  <tbody>
                    {shownCustomers.map((c) => (
                      <tr key={c.discord_id}>
                        <td><strong>{c.username || "—"}</strong><small><code>{c.discord_id}</code></small></td>
                        <td>{c.orders_count}</td>
                        <td>${money(c.total_spent)}</td>
                        <td>{formatDate(c.last_order_at, lang, false)}</td>
                        <td>{c.status === "blocked" ? <span className="status-badge status-rejected"><i />{t("Blocked", "محظور")}</span> : <span className="status-badge status-completed"><i />{t("Active", "نشط")}</span>}</td>
                        <td>{customersApi && <button type="button" className="details-button" onClick={() => toggleCustomer(c)}>{c.status === "blocked" ? t("Unblock", "إلغاء الحظر") : t("Block", "حظر")}</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {shownCustomers.length === 0 && <p className="muted">{t("No customers found.", "لا يوجد عملاء.")}</p>}
              </div>
            </section>
          )}

          {/* ───── الكوبونات ───── */}
          {active === "coupons" && (
            <div className="admin-two">
              <form className="admin-form-card" onSubmit={createCoupon}>
                <h3>{t("Create discount code", "إنشاء كود خصم")}</h3>
                <input required placeholder="CODE" value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })} />
                <div className="field-row">
                  <select value={newCoupon.discountType} onChange={(e) => setNewCoupon({ ...newCoupon, discountType: e.target.value })}>
                    <option value="percent">{t("Percent %", "نسبة %")}</option>
                    <option value="fixed">{t("Fixed USD", "مبلغ ثابت")}</option>
                  </select>
                  <input required type="number" min="0.01" step="0.01" max={newCoupon.discountType === "percent" ? 100 : undefined} value={newCoupon.discountValue} onChange={(e) => setNewCoupon({ ...newCoupon, discountValue: e.target.value })} />
                </div>
                <label className="field-label">{t("Expiry date (optional)", "تاريخ الانتهاء (اختياري)")}
                  <input type="date" value={newCoupon.expiresAt} onChange={(e) => setNewCoupon({ ...newCoupon, expiresAt: e.target.value })} />
                </label>
                <input type="number" min="1" placeholder={t("Usage limit (optional)", "حد الاستخدام (اختياري)")} value={newCoupon.usageLimit} onChange={(e) => setNewCoupon({ ...newCoupon, usageLimit: e.target.value })} />
                <fieldset className="product-picker">
                  <legend>{t("Applies to", "يشمل المنتجات")}</legend>
                  <small>{t("Leave all unchecked to apply to every product.", "اترك الكل غير محدد ليشمل جميع المنتجات.")}</small>
                  {products.map((p) => (
                    <label key={p.id}>
                      <input type="checkbox" checked={newCoupon.productIds.includes(p.id)} onChange={() => pickCouponProduct(p.id)} />
                      <span>{p.name}</span>
                    </label>
                  ))}
                </fieldset>
                <button className="primary-button" type="submit">{t("Create coupon", "إنشاء الكوبون")}</button>
              </form>

              <section className="admin-form-card">
                <h3>{t("Coupons", "الكوبونات")}</h3>
                {coupons.length === 0 && <p className="muted">{t("No coupons yet.", "لا توجد كوبونات بعد.")}</p>}
                {coupons.map((coupon) => {
                  const expiry = couponExpiry(coupon);
                  const expired = expiry && new Date(expiry) < new Date();
                  return (
                    <div className="coupon-admin-row" key={coupon.id}>
                      <span>
                        <strong>{coupon.code}</strong>
                        <small>{coupon.discount_type === "percent" ? `${coupon.discount_value}%` : `$${coupon.discount_value}`} · {coupon.usage_count || 0}{coupon.usage_limit ? `/${coupon.usage_limit}` : ""} {t("used", "استخدام")}</small>
                        <small>{expiry ? `${t("Expires", "ينتهي")} ${formatDate(expiry, lang, false)}` : t("No expiry", "بدون انتهاء")}{expired ? ` · ${t("Expired", "منتهي")}` : ""}</small>
                        <small>{couponProducts(coupon)}</small>
                      </span>
                      <button type="button" className="secondary-button" onClick={() => toggleCoupon(coupon)}>{coupon.active ? t("Disable", "تعطيل") : t("Enable", "تفعيل")}</button>
                    </div>
                  );
                })}
              </section>
            </div>
          )}

          {/* ───── التقييمات ───── */}
          {active === "reviews" && (
            <section className="detail-block">
              <h3>{t("Reviews awaiting moderation", "تقييمات بانتظار المراجعة")} ({reviews.length})</h3>
              {reviews.length === 0 && <p className="muted">{t("Nothing to review.", "لا يوجد ما يحتاج مراجعة.")}</p>}
              <div className="library-list">
                {reviews.map((review) => (
                  <article className="library-item" key={review.id}>
                    <div>
                      <strong>{review.product_name} · {review.username} · {"★".repeat(review.rating)}</strong>
                      {review.title && <small>{review.title}</small>}
                      <small>{review.body}</small>
                    </div>
                    <div className="library-item-actions">
                      <button type="button" className="primary-button" onClick={() => moderate(review, "approved")}>{t("Approve", "نشر")}</button>
                      <button type="button" className="secondary-button" onClick={() => moderate(review, "rejected")}>{t("Reject", "رفض")}</button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
