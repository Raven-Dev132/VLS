import { useEffect } from "react";
import { useStore } from "./StoreContext.jsx";
import { PageHead, StatusBadge } from "./Common.jsx";
import { API_URL, DEFAULT_AVATAR, formatDate, hideBrokenAvatar, money, statusKey } from "./lib.js";

export default function Account() {
  const { t, lang, user, login, logout, library, libraryLoading, loadLibrary, wishlistIds, adminAccess } = useStore();

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  if (!user) return null;

  const orders = library?.orders || [];
  const licenses = library?.licenses || [];
  const completed = orders.filter((order) => statusKey(order.status) === "completed");
  const spent = completed.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const recent = orders.slice(0, 5);

  return (
    <main className="page">
      <PageHead title={t("My account", "حسابي")} subtitle={t("Your profile, purchases and licenses.", "ملفك الشخصي ومشترياتك وتراخيصك.")} />

      <section className="profile-card">
        <img src={user.avatar || DEFAULT_AVATAR} alt="" onError={hideBrokenAvatar} />
        <div className="profile-info">
          <h2>{user.username}</h2>
          <dl className="spec-table">
            <div><dt>{t("Discord ID", "معرّف ديسكورد")}</dt><dd><code>{user.id || user.discord_id || "—"}</code></dd></div>
            <div>
              <dt>{t("Account status", "حالة الحساب")}</dt>
              <dd><span className="status-badge status-completed"><i />{t("Active", "نشط")}</span></dd>
            </div>
            <div>
              <dt>{t("Discord link", "ربط ديسكورد")}</dt>
              <dd><span className="link-state"><i className="status-dot" />{t("Connected and verified", "متصل وموثّق")}</span></dd>
            </div>
          </dl>
        </div>
        <div className="profile-actions">
          <button type="button" className="secondary-button" onClick={login}>{t("Reconnect Discord", "إعادة ربط ديسكورد")}</button>
          <button type="button" className="secondary-button" onClick={logout}>{t("Sign out", "تسجيل الخروج")}</button>
          {adminAccess && <a className="primary-button" href="#/admin">{t("Admin dashboard", "لوحة الإدارة")}</a>}
        </div>
      </section>

      <section className="stat-grid">
        <div><small>{t("Orders", "الطلبات")}</small><strong>{orders.length}</strong></div>
        <div><small>{t("Completed", "المكتملة")}</small><strong>{completed.length}</strong></div>
        <div><small>{t("Total spent", "إجمالي المشتريات")}</small><strong>${money(spent)}</strong></div>
        <div><small>{t("Licenses", "التراخيص")}</small><strong>{licenses.length}</strong></div>
        <div><small>{t("Saved products", "المنتجات المحفوظة")}</small><strong>{wishlistIds.length}</strong></div>
      </section>

      <section className="detail-block">
        <h2>{t("Purchases & licenses", "المشتريات والتراخيص")}</h2>
        {libraryLoading && !library ? (
          <p className="muted">{t("Loading your account...", "جارٍ تحميل بياناتك...")}</p>
        ) : licenses.length === 0 ? (
          <p className="muted">{t("No licenses yet. They appear here after payment is confirmed.", "لا توجد تراخيص حتى الآن. ستظهر هنا بعد تأكيد الدفع.")}</p>
        ) : (
          <div className="library-list">
            {licenses.map((license) => (
              <article className="library-item" key={license.id}>
                <div>
                  <strong>{license.product_name}</strong>
                  <small>
                    <a href={`#/orders/${encodeURIComponent(license.order_number)}`}>#{license.order_number}</a>
                    {" · "}
                    {license.latest_version ? `v${license.latest_version}` : t("Awaiting product upload", "بانتظار رفع الملف")}
                  </small>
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
        )}
      </section>

      <section className="detail-block">
        <div className="reviews-heading">
          <h2>{t("Order history", "سجل الطلبات")}</h2>
          <a className="details-button" href="#/orders">{t("View all orders", "عرض كل الطلبات")}</a>
        </div>
        {recent.length === 0 ? (
          <p className="muted">{t("No orders yet.", "لا توجد طلبات بعد.")}</p>
        ) : (
          <div className="order-list">
            {recent.map((order) => (
              <a className="order-row" key={order.order_number} href={`#/orders/${encodeURIComponent(order.order_number)}`}>
                <div className="order-row-main">
                  <strong>#{order.order_number}</strong>
                  <small>{formatDate(order.created_at, lang)}</small>
                </div>
                <p className="order-row-items">{(order.items || []).map((item) => `${item.name} × ${item.quantity}`).join("، ")}</p>
                <strong className="order-row-total">${money(order.total)}</strong>
                <StatusBadge status={order.status} />
              </a>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
