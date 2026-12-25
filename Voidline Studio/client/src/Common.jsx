import { useStore } from "./StoreContext.jsx";
import { STATUS_LABELS, statusKey } from "./lib.js";

export function StatusBadge({ status }) {
  const { lang } = useStore();
  const key = statusKey(status);
  return (
    <span className={`status-badge status-${key}`}>
      <i />
      {STATUS_LABELS[key][lang === "ar" ? 1 : 0]}
    </span>
  );
}

export function Breadcrumbs({ items }) {
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      {items.map((item, index) => (
        <span key={index}>
          {item.href ? <a href={item.href}>{item.label}</a> : <b>{item.label}</b>}
        </span>
      ))}
    </nav>
  );
}

export function PageHead({ title, subtitle, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function EmptyState({ title, text, href, action }) {
  return (
    <div className="no-products">
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {href && (
        <a className="primary-button" href={href}>
          {action}
        </a>
      )}
    </div>
  );
}
