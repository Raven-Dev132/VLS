import { useEffect, useMemo, useState } from "react";
import { useStore } from "./StoreContext.jsx";
import { Breadcrumbs, EmptyState, PageHead, StatusBadge } from "./Common.jsx";
import { API_URL, STATUS_KEYS, STATUS_LABELS, formatDate, money, statusKey } from "./lib.js";

function Timeline({ status }) {
  const { t, lang } = useStore();
  const key = statusKey(status);
  const steps = ["pending", "processing", "completed"];

  if (key === "rejected") {
    return (
      <div className="timeline-rejected">
        <strong>{STATUS_LABELS.rejected[lang === "ar" ? 1 : 0]}</strong>
        <span>{t("This order was rejected. Contact us in your Discord ticket for details.", "تم رفض هذا الطلب. تواصل معنا في تذكرتك على ديسكورد لمعرفة التفاصيل.")}</span>
      </div>
    );
  }

  const index = steps.indexOf(key);
  return (
    <ol className="timeline">
      {steps.map((step, i) => {
        const done = key === "completed" || i < index;
        const current = !done && i === index;
        return (
          <li key={step} className={done ? "done" : current ? "current" : ""}>
            <span className="timeline-dot">{done ? "✓" : i + 1}</span>
            <b>{STATUS_LABELS[step][lang === "ar" ? 1 : 0]}</b>
          </li>
        );
      })}
    </ol>
  );
}

function OrderDetail({ order, licenses }) {
  const { t, lang } = useStore();
  const items = order.items || [];
  const discount = Number(order.discount ?? order.discount_amount ?? 0);
  const coupon = order.coupon_code || order.couponCode;
  const ticket = order.ticket_url || order.ticketUrl;

  return (
    <div className="order-detail">
      <div className="order-detail-head">
        <div>
          <span className="muted">{t("Order number", "رقم الطلب")}</span>
          <h2>#{order.order_number}</h2>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <Timeline status={order.status} />

      <div className="order-detail-grid">
        <section className="detail-block">
          <h3>{t("Items", "المنتجات")}</h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Product", "المنتج")}</th>
                  <th>{t("Qty", "الكمية")}</th>
                  <th>{t("Price", "السعر")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={index}>
                    <td>{item.name}</td>
                    <td>{item.quantity}</td>
                    <td>{item.price != null ? `$${money(Number(item.price) * Number(item.quantity || 1))}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="order-totals">
            {discount > 0 && (
              <div><span>{t("Discount", "الخصم")}{coupon ? ` (${coupon})` : ""}</span><strong>−${money(discount)}</strong></div>
            )}
            <div className="order-total-line"><span>{t("Total", "الإجمالي")}</span><strong>${money(order.total)}</strong></div>
          </div>
        </section>

        <aside className="detail-block">
          <h3>{t("Order details", "تفاصيل الطلب")}</h3>
          <dl className="spec-table">
            <div><dt>{t("Placed on", "تاريخ الطلب")}</dt><dd>{formatDate(order.created_at, lang)}</dd></div>
            {order.payment_method && <div><dt>{t("Payment", "الدفع")}</dt><dd>{order.payment_method}</dd></div>}
            <div><dt>{t("Status", "الحالة")}</dt><dd><StatusBadge status={order.status} /></dd></div>
          </dl>
          {ticket && (
            <a className="secondary-button" href={ticket} target="_blank" rel="noreferrer">
              {t("Open Discord ticket", "فتح تذكرة ديسكورد")}
            </a>
          )}
        </aside>
      </div>

      {licenses.length > 0 && (
        <section className="detail-block">
          <h3>{t("Licenses & downloads", "التراخيص والتنزيلات")}</h3>
          <div className="library-list">
            {licenses.map((license) => (
              <article className="library-item" key={license.id}>
                <div>
                  <strong>{license.product_name}</strong>
                  <small>{license.latest_version ? `v${license.latest_version}` : t("Awaiting product upload", "بانتظار رفع الملف")}</small>
                  <code>{license.license_key}</code>
                </div>
                <div className="library-item-actions">
                  <span className={`license-status ${license.status}`}>{license.status}</span>
                  {license.latest_version && (
                    <a className="primary-button" href={`${API_URL}/api/customer/licenses/${license.id}/download`} target="_blank" rel="noreferrer">
                      {t("Download", "تحميل")}
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function Orders({ orderNumber }) {
  const { t, lang, library, libraryLoading, loadLibrary } = useStore();
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const orders = useMemo(() => library?.orders || [], [library]);
  const counts = useMemo(() => {
    const result = { all: orders.length };
    STATUS_KEYS.forEach((key) => {
      result[key] = orders.filter((order) => statusKey(order.status) === key).length;
    });
    return result;
  }, [orders]);

  const visible = orders.filter((order) => {
    const matchesStatus = filter === "all" || statusKey(order.status) === filter;
    const matchesQuery = !query.trim() || String(order.order_number).toLowerCase().includes(query.trim().toLowerCase().replace("#", ""));
    return matchesStatus && matchesQuery;
  });

  /* تفاصيل طلب واحد */
  if (orderNumber) {
    const order = orders.find((item) => String(item.order_number) === String(orderNumber));
    const licenses = (library?.licenses || []).filter((l) => String(l.order_number) === String(orderNumber));
    return (
      <main className="page">
        <Breadcrumbs
          items={[
            { label: t("Orders", "الطلبات"), href: "#/orders" },
            { label: `#${orderNumber}` },
          ]}
        />
        {libraryLoading && !order ? (
          <p className="muted">{t("Loading your orders...", "جارٍ تحميل طلباتك...")}</p>
        ) : order ? (
          <OrderDetail order={order} licenses={licenses} />
        ) : (
          <EmptyState
            title={t("Order not found", "الطلب غير موجود")}
            text={t("Check the order number or return to your orders list.", "تحقق من رقم الطلب أو ارجع إلى قائمة طلباتك.")}
            href="#/orders"
            action={t("My orders", "طلباتي")}
          />
        )}
      </main>
    );
  }

  /* قائمة الطلبات */
  return (
    <main className="page">
      <PageHead
        title={t("Order tracking", "تتبّع الطلبات")}
        subtitle={t("Follow every order from pending to completed.", "تابع كل طلب من الانتظار حتى الاكتمال.")}
      />

      <div className="orders-toolbar">
        <div className="chip-row">
          {["all", ...STATUS_KEYS].map((key) => (
            <button
              type="button"
              key={key}
              className={filter === key ? "category active" : "category"}
              onClick={() => setFilter(key)}
            >
              {key === "all" ? t("All", "الكل") : STATUS_LABELS[key][lang === "ar" ? 1 : 0]} ({counts[key]})
            </button>
          ))}
        </div>
        <label className="inline-search">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Find by order number", "ابحث برقم الطلب")}
            aria-label={t("Find by order number", "ابحث برقم الطلب")}
          />
        </label>
      </div>

      {libraryLoading && !library ? (
        <p className="muted">{t("Loading your orders...", "جارٍ تحميل طلباتك...")}</p>
      ) : visible.length === 0 ? (
        <EmptyState
          title={orders.length ? t("No orders match", "لا توجد طلبات مطابقة") : t("No orders yet", "لا توجد طلبات بعد")}
          text={orders.length ? undefined : t("Your orders will appear here after checkout.", "ستظهر طلباتك هنا بعد إتمام الطلب.")}
          href={orders.length ? undefined : "#store"}
          action={t("Browse products", "تصفّح المنتجات")}
        />
      ) : (
        <div className="order-list">
          {visible.map((order) => (
            <a className="order-row" key={order.order_number} href={`#/orders/${encodeURIComponent(order.order_number)}`}>
              <div className="order-row-main">
                <strong>#{order.order_number}</strong>
                <small>{formatDate(order.created_at, lang)}</small>
              </div>
              <p className="order-row-items">
                {(order.items || []).map((item) => `${item.name} × ${item.quantity}`).join("، ")}
              </p>
              <strong className="order-row-total">${money(order.total)}</strong>
              <StatusBadge status={order.status} />
            </a>
          ))}
        </div>
      )}
    </main>
  );
}
