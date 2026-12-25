import { useCallback, useEffect, useState } from "react";
import { useStore } from "./StoreContext.jsx";
import { api } from "./lib.js";

const STATUS_LABELS = {
  pending: ["Pending", "بانتظار المراجعة"],
  approved: ["Approved", "تمت الموافقة"],
  rejected: ["Rejected", "مرفوض"],
};

const SEVERITY_LABELS = {
  low: ["Low", "منخفض"],
  medium: ["Medium", "متوسط"],
  high: ["High", "مرتفع"],
  critical: ["Critical", "حرج"],
};

function dateLabel(value, lang) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(lang === "ar" ? "ar" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function SecurityCenter() {
  const {
    lang,
    t,
    user,
    securityAccess,
    securityChecked,
    notify,
  } = useStore();

  const [status, setStatus] = useState("pending");
  const [events, setEvents] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    const result = await api(
      `/api/security/events?status=${encodeURIComponent(status)}&limit=100`
    );

    if (result.ok && Array.isArray(result.data?.events)) {
      setEvents(result.data.events);
    } else {
      setEvents([]);
      notify(
        result.data?.message ||
          t("Unable to load security events.", "تعذر تحميل الأحداث الأمنية."),
        true
      );
    }
    setLoading(false);
  }, [status, notify]);

  const loadDetails = useCallback(async (eventId) => {
    setDetailsLoading(true);
    setSelectedId(eventId);
    setDetails(null);

    const result = await api(`/api/security/events/${eventId}`);

    if (result.ok) {
      setDetails(result.data);
    } else {
      notify(
        result.data?.message ||
          t("Unable to load event details.", "تعذر تحميل تفاصيل الحادثة."),
        true
      );
    }
    setDetailsLoading(false);
  }, [notify]);

  useEffect(() => {
    if (user && securityAccess) {
      loadEvents();
    }
  }, [user, securityAccess, loadEvents]);

  async function reviewEvent(decision) {
    if (!selectedId || busy) return;

    const isApproval = decision === "approved";
    const confirmed = window.confirm(
      isApproval
        ? t(
            "Approve this event and publish a neutral security notice to Discord?",
            "هل تريد الموافقة على الحادثة ونشر إشعار أمني محايد في ديسكورد؟"
          )
        : t(
            "Reject this event? Its evidence will remain in the internal audit record.",
            "هل تريد رفض الحادثة؟ ستبقى أدلتها محفوظة في سجل التدقيق الداخلي."
          )
    );

    if (!confirmed) return;

    setBusy(true);
    const result = await api(`/api/security/events/${selectedId}/review`, {
      method: "POST",
      body: { decision },
    });
    setBusy(false);

    if (!result.ok) {
      notify(
        result.data?.message ||
          t("The review could not be completed.", "تعذرت معالجة المراجعة."),
        true
      );
      if (result.data?.decision === "approved") {
        await loadDetails(selectedId);
      }
      return;
    }

    notify(
      isApproval
        ? t("Event approved and processed.", "تمت الموافقة على الحادثة ومعالجتها.")
        : t("Event rejected. Its audit record was retained.", "تم رفض الحادثة مع الاحتفاظ بسجلها."),
    );

    setDetails(null);
    setSelectedId(null);
    await loadEvents();
  }

  if (!user) {
    return (
      <main className="security-page">
        <div className="security-message">
          <h1>{t("Security Center", "مركز الحماية")}</h1>
          <p>{t("Please sign in with Discord.", "يرجى تسجيل الدخول عبر ديسكورد.")}</p>
        </div>
      </main>
    );
  }

  if (!securityChecked) {
    return (
      <main className="security-page">
        <div className="security-message">
          {t("Checking security permissions...", "جارٍ التحقق من صلاحيات الحماية...")}
        </div>
      </main>
    );
  }

  if (!securityAccess) {
    return (
      <main className="security-page">
        <div className="security-message">
          <h1>{t("Access denied", "تم رفض الوصول")}</h1>
          <p>
            {t(
              "Your Discord account does not have permission to access this area.",
              "حساب ديسكورد الخاص بك لا يملك صلاحية الوصول إلى هذا القسم."
            )}
          </p>
          <a href="#home" className="security-back-link">
            {t("Back to store", "العودة إلى المتجر")}
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="security-page">
      <div className="security-container">
        <header className="security-header">
          <div>
            <span className="security-eyebrow">VOIDLINE STUDIO</span>
            <h1>{t("Security Center", "مركز الحماية")}</h1>
            <p>
              {t(
                "Review security events and record authorized decisions.",
                "راجع الأحداث الأمنية وسجّل القرارات المصرح بها."
              )}
            </p>
          </div>
          <button
            type="button"
            className="security-refresh"
            onClick={loadEvents}
            disabled={loading}
          >
            {loading
              ? t("Loading...", "جارٍ التحميل...")
              : t("Refresh", "تحديث")}
          </button>
        </header>

        <div className="security-notice">
          <strong>{t("Privacy protection", "حماية الخصوصية")}</strong>
          <p>
            {t(
              "IP addresses and private connection data are not displayed or published in this center's event list.",
              "لا تُعرض عناوين IP أو بيانات الاتصال الخاصة في قائمة الحوادث أو الإشعارات العامة."
            )}
          </p>
        </div>

        <div className="security-tabs" role="tablist">
          {Object.entries(STATUS_LABELS).map(([key, labels]) => (
            <button
              type="button"
              role="tab"
              aria-selected={status === key}
              className={status === key ? "active" : ""}
              key={key}
              onClick={() => {
                setStatus(key);
                setSelectedId(null);
                setDetails(null);
              }}
            >
              {lang === "ar" ? labels[1] : labels[0]}
            </button>
          ))}
        </div>

        <div className="security-layout">
          <section className="security-event-list">
            <div className="security-section-heading">
              <h2>{t("Security events", "الأحداث الأمنية")}</h2>
              <span>{events.length}</span>
            </div>

            {loading ? (
              <div className="security-empty">{t("Loading events...", "جارٍ تحميل الأحداث...")}</div>
            ) : events.length === 0 ? (
              <div className="security-empty">
                {t("No events found in this category.", "لا توجد أحداث في هذه الفئة.")}
              </div>
            ) : (
              events.map((event) => (
                <button
                  type="button"
                  key={event.id}
                  className={`security-event-card ${selectedId === event.id ? "selected" : ""}`}
                  onClick={() => loadDetails(event.id)}
                >
                  <div className="security-event-card-top">
                    <strong>#{event.id} · {event.event_type}</strong>
                    <span className={`security-severity severity-${event.severity}`}>
                      {lang === "ar"
                        ? SEVERITY_LABELS[event.severity]?.[1] || event.severity
                        : SEVERITY_LABELS[event.severity]?.[0] || event.severity}
                    </span>
                  </div>
                  <span className="security-event-user">
                    {event.username || t("Unknown account", "حساب غير معروف")}
                    {event.discord_id ? ` · ${event.discord_id}` : ""}
                  </span>
                  <span className="security-event-date">
                    {dateLabel(event.created_at, lang)}
                  </span>
                </button>
              ))
            )}
          </section>

          <section className="security-details">
            {!selectedId ? (
              <div className="security-empty security-details-empty">
                <h2>{t("Event details", "تفاصيل الحادثة")}</h2>
                <p>{t("Select an event to review its information.", "اختر حادثة لمراجعة معلوماتها.")}</p>
              </div>
            ) : detailsLoading ? (
              <div className="security-empty">{t("Loading details...", "جارٍ تحميل التفاصيل...")}</div>
            ) : details?.event ? (
              <>
                <div className="security-section-heading">
                  <h2>{t("Event details", "تفاصيل الحادثة")} #{details.event.id}</h2>
                </div>

                <dl className="security-data-grid">
                  <div>
                    <dt>{t("Event type", "نوع الحدث")}</dt>
                    <dd>{details.event.event_type}</dd>
                  </div>
                  <div>
                    <dt>{t("Severity", "الخطورة")}</dt>
                    <dd>{lang === "ar"
                      ? SEVERITY_LABELS[details.event.severity]?.[1] || details.event.severity
                      : SEVERITY_LABELS[details.event.severity]?.[0] || details.event.severity}</dd>
                  </div>
                  <div>
                    <dt>{t("Account", "الحساب")}</dt>
                    <dd>{details.event.username || "—"}</dd>
                  </div>
                  <div>
                    <dt>Discord ID</dt>
                    <dd>{details.event.discord_id || "—"}</dd>
                  </div>
                  <div>
                    <dt>{t("Created at", "تاريخ التسجيل")}</dt>
                    <dd>{dateLabel(details.event.created_at, lang)}</dd>
                  </div>
                  <div>
                    <dt>{t("Review status", "حالة المراجعة")}</dt>
                    <dd>{lang === "ar"
                      ? STATUS_LABELS[details.event.review_status]?.[1] || details.event.review_status
                      : STATUS_LABELS[details.event.review_status]?.[0] || details.event.review_status}</dd>
                  </div>
                </dl>

                <div className="security-description">
                  <h3>{t("Description", "الوصف")}</h3>
                  <p>{details.event.description || t("No description provided.", "لا يوجد وصف.")}</p>
                </div>

                {details.review && (
                  <div className="security-description">
                    <h3>{t("Review record", "سجل المراجعة")}</h3>
                    <p>
                      {t("Decision", "القرار")}: {details.review.decision}
                    </p>
                    <p>
                      {t("Reviewed at", "تاريخ المراجعة")}: {dateLabel(details.review.decided_at, lang)}
                    </p>
                    {details.review.published_at && (
                      <p>
                        {t("Published at", "تاريخ النشر")}: {dateLabel(details.review.published_at, lang)}
                      </p>
                    )}
                  </div>
                )}

                {status === "pending" && (
                  <div className="security-review-actions">
                    <button
                      type="button"
                      className="security-approve"
                      disabled={busy}
                      onClick={() => reviewEvent("approved")}
                    >
                      {busy ? t("Processing...", "جارٍ التنفيذ...") : t("Approve and publish notice", "الموافقة ونشر إشعار")}
                    </button>
                    <button
                      type="button"
                      className="security-reject"
                      disabled={busy}
                      onClick={() => reviewEvent("rejected")}
                    >
                      {t("Reject event", "رفض الحادثة")}
                    </button>
                  </div>
                )}

                <div className="security-audit">
                  <h3>{t("Audit history", "سجل التدقيق")}</h3>
                  {!details.audit?.length ? (
                    <p>{t("No audit entries yet.", "لا توجد إدخالات تدقيق بعد.")}</p>
                  ) : (
                    details.audit.map((entry, index) => (
                      <div className="security-audit-entry" key={`${entry.created_at}-${index}`}>
                        <strong>{entry.action}</strong>
                        <span>{entry.actor_discord_id}</span>
                        <time>{dateLabel(entry.created_at, lang)}</time>
                        {entry.notes && <p>{entry.notes}</p>}
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="security-empty">
                {t("Unable to display this event.", "تعذر عرض هذه الحادثة.")}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}