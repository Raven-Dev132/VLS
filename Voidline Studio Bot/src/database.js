import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(currentDir, '..');
const dataDir = path.join(projectDir, 'data');
const dbPath = path.join(dataDir, 'voidline.sqlite');

mkdirSync(dataDir, { recursive: true });

const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS warnings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  review TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS review_likes (
  review_id INTEGER NOT NULL,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (review_id, user_id)
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  channel_id TEXT UNIQUE,
  opener_id TEXT NOT NULL,
  claimed_by TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  content TEXT NOT NULL,
  message_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS automod_hits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  invoice_number TEXT UNIQUE,
  customer_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'unpaid'
    CHECK(status IN ('unpaid', 'paid', 'cancelled')),
  payment_method TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT,
  order_number TEXT
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  FOREIGN KEY(invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL,
  guild_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_payment_id TEXT,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending', 'succeeded', 'failed', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  UNIQUE(provider, provider_payment_id)
);

CREATE TABLE IF NOT EXISTS store_orders (
  order_number TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  total_cents INTEGER NOT NULL,
  items_json TEXT NOT NULL,
  channel_id TEXT,
  status TEXT NOT NULL DEFAULT 'received',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS invoice_delivery (
  invoice_id INTEGER PRIMARY KEY,
  customer_dm_status TEXT NOT NULL DEFAULT 'pending',
  ticket_status TEXT NOT NULL DEFAULT 'pending',
  customer_dm_attempted_at TEXT,
  ticket_attempted_at TEXT,
  last_error TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_invoices_customer
ON invoices(guild_id, customer_id);

CREATE INDEX IF NOT EXISTS idx_invoices_status
ON invoices(guild_id, status);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_invoice
ON payment_transactions(invoice_id);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_status
ON payment_transactions(status);
`);


const storeOrderColumns = db
  .prepare("PRAGMA table_info('store_orders')")
  .all()
  .map(column => column.name);

if (!storeOrderColumns.includes('subtotal_cents')) {
  db.exec('ALTER TABLE store_orders ADD COLUMN subtotal_cents INTEGER');
}
if (!storeOrderColumns.includes('discount_cents')) {
  db.exec('ALTER TABLE store_orders ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0');
}
if (!storeOrderColumns.includes('coupon_code')) {
  db.exec('ALTER TABLE store_orders ADD COLUMN coupon_code TEXT');
}

const invoiceColumns = db
  .prepare("PRAGMA table_info('invoices')")
  .all()
  .map(column => column.name);

if (!invoiceColumns.includes('order_number')) {
  db.exec('ALTER TABLE invoices ADD COLUMN order_number TEXT');
}

 // Migrate invoice_delivery to support the "sending" status.
const invoiceDeliverySchema = db.prepare(`
  SELECT sql FROM sqlite_master
  WHERE type = 'table' AND name = 'invoice_delivery'
`).get()?.sql || '';

if (!invoiceDeliverySchema.includes("'sending'")) {
  const migrateInvoiceDelivery = db.transaction(() => {
    db.exec(`
      CREATE TABLE invoice_delivery_new (
        invoice_id INTEGER PRIMARY KEY,
        customer_dm_status TEXT NOT NULL DEFAULT 'pending'
          CHECK(customer_dm_status IN ('pending', 'sending', 'sent', 'failed')),
        ticket_status TEXT NOT NULL DEFAULT 'pending'
          CHECK(ticket_status IN ('pending', 'sending', 'sent', 'failed')),
        customer_dm_attempted_at TEXT,
        ticket_attempted_at TEXT,
        last_error TEXT,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
      );

      INSERT INTO invoice_delivery_new (
        invoice_id, customer_dm_status, ticket_status,
        customer_dm_attempted_at, ticket_attempted_at,
        last_error, updated_at
      )
      SELECT
        invoice_id, customer_dm_status, ticket_status,
        customer_dm_attempted_at, ticket_attempted_at,
        last_error, updated_at
      FROM invoice_delivery;

      DROP TABLE invoice_delivery;
      ALTER TABLE invoice_delivery_new RENAME TO invoice_delivery;
    `);
  });

  migrateInvoiceDelivery();
  console.log('Invoice delivery status migration completed.');
}

db.exec(`
CREATE INDEX IF NOT EXISTS idx_invoices_order_number
ON invoices(guild_id, order_number);

CREATE INDEX IF NOT EXISTS idx_store_orders_customer
ON store_orders(guild_id, customer_id);

CREATE INDEX IF NOT EXISTS idx_invoice_delivery_status
ON invoice_delivery(customer_dm_status, ticket_status);
`);

console.log('Voidline Studio database initialized safely.');

export default db;
