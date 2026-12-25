
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const dataDirectory = path.join(__dirname, "data");

if (!fs.existsSync(dataDirectory)) {
  fs.mkdirSync(dataDirectory, { recursive: true });
}

const db = new Database(path.join(dataDirectory, "store.sqlite"));

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discord_id TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL,
    avatar TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT NOT NULL UNIQUE,
    discord_id TEXT NOT NULL,
    items TEXT NOT NULL,
    total REAL NOT NULL,
    payment_method TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    ticket_channel_id TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_orders_discord_id
  ON orders(discord_id);
`);


db.exec(`
  CREATE TABLE IF NOT EXISTS management_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discord_id TEXT NOT NULL,
    username TEXT NOT NULL,
    application_data TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK(status IN ('pending', 'accepted', 'rejected')),
    discord_channel_id TEXT,
    discord_message_id TEXT,
    reviewed_by TEXT,
    reviewed_at TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_management_applications_discord
  ON management_applications(discord_id);

  CREATE INDEX IF NOT EXISTS idx_management_applications_status
  ON management_applications(status);

  CREATE UNIQUE INDEX IF NOT EXISTS idx_one_pending_application
  ON management_applications(discord_id)
  WHERE status = 'pending';
`);


module.exports = db;

// Voidline Studio digital-delivery schema (additive: legacy users/orders are preserved).
db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL DEFAULT 'General',
    description TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    features TEXT NOT NULL DEFAULT '[]',
    requirements TEXT NOT NULL DEFAULT '[]',
    compatibility TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    price REAL NOT NULL DEFAULT 0 CHECK(price >= 0),
    active INTEGER NOT NULL DEFAULT 1,
    featured INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS product_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    changelog TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL,
    storage_name TEXT NOT NULL UNIQUE,
    file_size INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    created_by TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(product_id, version)
  );

  CREATE TABLE IF NOT EXISTS licenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    license_key TEXT NOT NULL UNIQUE,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    order_number TEXT NOT NULL,
    discord_id TEXT NOT NULL,
    product_id INTEGER NOT NULL REFERENCES products(id),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','revoked')),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_licenses_customer ON licenses(discord_id);
  CREATE INDEX IF NOT EXISTS idx_licenses_product ON licenses(product_id);

  CREATE TABLE IF NOT EXISTS downloads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    license_id INTEGER NOT NULL REFERENCES licenses(id),
    version_id INTEGER NOT NULL REFERENCES product_versions(id),
    discord_id TEXT NOT NULL,
    ip_hash TEXT,
    downloaded_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS coupons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE COLLATE NOCASE,
    discount_type TEXT NOT NULL CHECK(discount_type IN ('percent','fixed')),
    discount_value REAL NOT NULL CHECK(discount_value > 0),
    active INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT,
    usage_limit INTEGER,
    usage_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS payment_confirmations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id),
    confirmed_by TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    confirmed_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

// OneSync identifiers linked to existing licenses.
db.exec(`
  CREATE TABLE IF NOT EXISTS license_onesync (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    license_id INTEGER NOT NULL
      REFERENCES licenses(id) ON DELETE CASCADE,
    onesync_id TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(license_id, onesync_id)
  );

  CREATE INDEX IF NOT EXISTS idx_license_onesync_license
  ON license_onesync(license_id);
`);

// Additive migrations for coupon totals; existing order rows default to no discount.
const existingOrderColumns = new Set(db.prepare("PRAGMA table_info(orders)").all().map(column => column.name));
if (!existingOrderColumns.has("discount")) db.exec("ALTER TABLE orders ADD COLUMN discount REAL NOT NULL DEFAULT 0");
if (!existingOrderColumns.has("coupon_id")) db.exec("ALTER TABLE orders ADD COLUMN coupon_id INTEGER REFERENCES coupons(id)");
db.exec(`
  CREATE TABLE IF NOT EXISTS coupon_redemptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    coupon_id INTEGER NOT NULL REFERENCES coupons(id),
    order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id),
    discord_id TEXT NOT NULL,
    redeemed_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed the three existing products without changing their existing IDs or prices.
const seedProducts = [
  { id: 1, name: "VL-JAMMER", category: "Scripts", description: "Introducing VL-JAMMER by Voidline Studios.", details: " An immersive signal jamming system inspired by  🟠, featuring realistic interactions and smooth custom animations.", price: 6.99, image: "/image/VL-JAMMER.png", featured: 1 },
  { id: 2, name: "VL-DRONE", category: "Scripts", description: "Introducing VL-DRONE by VOIDLINE Studios.", details: "Launch a tactical drone from your hand, scan suspects through its live camera, and capture the scene with 9× zoom and night vision.", price: 4.99, image: "/image/VL-DRONE.png", featured: 1 },
  {
    id: 3,
    name: "VL-BEAN MACHINE",
    category: "Maps",
    description: "Introducing VL-BEAN MACHINE by VOIDLINE Studios.",
    details: [
      "A fully equipped café next to Fleeca Bank in Legion Square!",
      "Wood and stone bar with seating by the windows.",
      "Private staff room featuring lockers, a lounge area, a kitchenette, and storage.",
      "Optimized collisions and portals.",
      "Performance-friendly: only 4 custom models and 1 texture file.",
      "Compatible with all frameworks: Qbox, QBCore, and ESX."
    ].join("\n"),
    price: 4.99,
    image: "/image/VL-BEAN-MACHINE.png",
    featured: 0
  }
  
];

const insertProduct = db.prepare(`
  INSERT OR IGNORE INTO products
  (id, name, category, description, details, features, price, image_url, featured, sort_order)
  VALUES (@id, @name, @category, @description, @details, @features, @price, @image, @featured, @id)
`);
for (const product of seedProducts) {
  insertProduct.run({ ...product, features: JSON.stringify(product.features) });
}



// Voidline Studio Security Center schema.
db.exec(`
  CREATE TABLE IF NOT EXISTS security_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discord_id TEXT,
    username TEXT,
    event_type TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    ip_address TEXT,
    severity TEXT NOT NULL DEFAULT 'medium'
      CHECK(severity IN ('low','medium','high','critical')),
    review_status TEXT NOT NULL DEFAULT 'pending'
      CHECK(review_status IN ('pending','approved','rejected')),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TEXT,
    reviewed_by TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_security_events_discord
  ON security_events(discord_id);

  CREATE INDEX IF NOT EXISTS idx_security_events_status
  ON security_events(review_status, created_at);

  CREATE TABLE IF NOT EXISTS security_alert_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL UNIQUE
      REFERENCES security_events(id) ON DELETE CASCADE,
    decision TEXT NOT NULL DEFAULT 'pending'
      CHECK(decision IN ('pending','approved','rejected')),
    decided_by TEXT,
    decided_at TEXT,
    published_at TEXT,
    discord_message_id TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS security_audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER REFERENCES security_events(id) ON DELETE SET NULL,
    actor_discord_id TEXT NOT NULL,
    action TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_security_audit_event
  ON security_audit_log(event_id);
`);
// Additive customer-experience features: wishlist and verified-purchase reviews.
db.exec(`
  CREATE TABLE IF NOT EXISTS wishlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discord_id TEXT NOT NULL,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(discord_id, product_id)
  );
  CREATE INDEX IF NOT EXISTS idx_wishlists_customer ON wishlists(discord_id);

  CREATE TABLE IF NOT EXISTS product_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    discord_id TEXT NOT NULL,
    username TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(product_id, discord_id)
  );
  CREATE INDEX IF NOT EXISTS idx_product_reviews_public ON product_reviews(product_id, status, created_at);
`);
