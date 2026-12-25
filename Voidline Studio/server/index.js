
require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const cors = require("cors");
const session = require("express-session");
const BetterSQLiteSessionStore = require("./sessionStore");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const db = require("./database");
const { CATALOG } = require("./catalog");

const PRODUCT_IDS = {
  "1": "VIP Package",
  "2": "Custom Vehicle",
  "3": "Extra Character Slot"
};

const app = express();

app.use(helmet());
const PRIVATE_DOWNLOADS = path.join(__dirname, "private-downloads");
fs.mkdirSync(PRIVATE_DOWNLOADS, { recursive: true });

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173",
  credentials: true
}));

app.use(express.json());

app.use(session({
  store: new BetterSQLiteSessionStore(path.join(__dirname, "sessions.sqlite")),

  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true,

  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 365 * 24 * 60 * 60 * 1000
  }
}));

// General API rate limit
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === "/health",
  message: {
    success: false,
    message: "Too many requests. Please try again later."
  }
});

// Discord OAuth rate limit
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Please try again later."
  }
});

// Apply limits
app.use("/api", apiLimiter);
app.use("/auth/discord", authLimiter);

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({
      success: false,
      message: "ÙŠØ¬Ø¨ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„ Ø£ÙˆÙ„Ø§Ù‹"
    });
  }

  next();
}

async function createOrderTicket(order) {
  const response = await fetch(
    "http://127.0.0.1:3101/orders/create-ticket",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-voidlinestudio-secret": process.env.VOIDLINESTUDIO_BRIDGE_SECRET
      },
      body: JSON.stringify(order)
    }
  );

  const result = await response.json();

  if (!response.ok || !result.success || !result.ticketChannelId) {
    throw new Error(
      result.message || "Failed to create ticket through main bot"
    );
  }

  return {
    id: result.ticketChannelId
  };
}



async function publishProductReview(review) {
  const secret = process.env.VOIDLINESTUDIO_BRIDGE_SECRET;

  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("Discord bridge secret is not configured");
  }

  const response = await fetch("http://127.0.0.1:3101/reviews/publish", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-voidlinestudio-secret": secret
    },
    body: JSON.stringify(review),
    signal: AbortSignal.timeout(15000)
  });

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("Invalid response from Discord review bridge");
  }

  if (!response.ok || result?.success !== true) {
    throw new Error(
      result?.message || "Failed to publish product review to Discord"
    );
  }

  return result;
}

async function checkDiscordAdmin(discordId) {
  if (
    typeof discordId !== "string" ||
    !/^\d{17,20}$/.test(discordId)
  ) {
    return false;
  }

  const secret = process.env.VOIDLINESTUDIO_BRIDGE_SECRET;

  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("Bridge secret is not configured");
  }

  const response = await fetch(
    "http://127.0.0.1:3101/auth/check-admin",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-voidlinestudio-secret": secret
      },
      body: JSON.stringify({ discordId }),
      signal: AbortSignal.timeout(6000)
    }
  );

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("Invalid response from Discord bridge");
  }

  if (
    !response.ok ||
    result?.success !== true ||
    typeof result.isAdmin !== "boolean"
  ) {
    throw new Error(
      result?.message || "Discord role verification failed"
    );
  }

  return result.isAdmin;
}

async function requireAdmin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({
      success: false,
      message: "ÙŠØ¬Ø¨ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„ Ø£ÙˆÙ„Ø§Ù‹"
    });
  }

  try {
    const isAdmin = await checkDiscordAdmin(
      req.session.user.discordId
    );

    if (!isAdmin) {
      return res.status(403).json({
        success: false,
        message: "Ù„ÙŠØ³ Ù„Ø¯ÙŠÙƒ Ø±ØªØ¨Ø© Ø§Ù„Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ù…Ø·Ù„ÙˆØ¨Ø© ÙÙŠ Discord"
      });
    }

    return next();
  } catch (error) {
    console.error("[Admin Authorization] Verification failed:", error);

    return res.status(503).json({
      success: false,
      message: "ØªØ¹Ø°Ø± Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† ØµÙ„Ø§Ø­ÙŠØ© Discord Ø­Ø§Ù„ÙŠØ§Ù‹"
    });
  }
}

async function checkDiscordSecurityAccess(discordId) {
  if (
    typeof discordId !== "string" ||
    !/^\d{17,20}$/.test(discordId)
  ) {
    return false;
  }

  const secret = process.env.VOIDLINESTUDIO_BRIDGE_SECRET;

  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("Bridge secret is not configured");
  }

  const response = await fetch(
    "http://127.0.0.1:3101/auth/check-security-access",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-voidlinestudio-secret": secret
      },
      body: JSON.stringify({ discordId }),
      signal: AbortSignal.timeout(6000)
    }
  );

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("Invalid response from Discord bridge");
  }

  if (
    !response.ok ||
    result?.success !== true ||
    typeof result.hasAccess !== "boolean"
  ) {
    throw new Error(
      result?.message || "Security role verification failed"
    );
  }

  return result.hasAccess;
}

async function requireSecurityAccess(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({
      success: false,
      hasAccess: false,
      message: "Login required"
    });
  }

  try {
    const hasAccess = await checkDiscordSecurityAccess(
      req.session.user.discordId
    );

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        hasAccess: false,
        message: "Security access denied"
      });
    }

    return next();
  } catch (error) {
    console.error("[Security Authorization] Verification failed:", error);

    return res.status(503).json({
      success: false,
      hasAccess: false,
      message: "Security authorization is temporarily unavailable"
    });
  }
}

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Voidline Studio API is running"
  });
});


app.get("/api/discord/online", async (req, res) => {
  try {
    const guildId = process.env.GUILD_ID;

    if (!guildId) {
      return res.status(500).json({
        success: false,
        message: "Discord Guild ID is not configured"
      });
    }

    const response = await fetch(
      `https://discord.com/api/guilds/${guildId}/widget.json`
    );

    if (!response.ok) {
      console.error("[Discord Widget] HTTP:", response.status);

      return res.status(502).json({
        success: false,
        message: "Discord Widget is unavailable"
      });
    }

    const data = await response.json();

    return res.json({
      success: true,
      presence_count:
        typeof data.presence_count === "number"
          ? data.presence_count
          : 0
    });

  } catch (error) {
    console.error("[Discord Widget] Error:", error);

    return res.status(502).json({
      success: false,
      message: "Failed to fetch Discord Widget"
    });
  }
});


app.get("/api/account", (req, res) => {
  res.json({
    loggedIn: Boolean(req.session.user),
    user: req.session.user || null
  });
});

// Check admin access
app.get("/api/admin/access", requireLogin, async (req, res) => {
  try {
    const isAdmin = await checkDiscordAdmin(
      req.session.user.discordId
    );

    return res.json({
      success: true,
      isAdmin
    });
  } catch (error) {
    console.error("[Admin Access] Verification failed:", error);

    return res.status(503).json({
      success: false,
      isAdmin: false,
      message: "ØªØ¹Ø°Ø± Ø§Ù„ØªØ­Ù‚Ù‚ Ù…Ù† ØµÙ„Ø§Ø­ÙŠØ© Discord Ø­Ø§Ù„ÙŠØ§Ù‹"
    });
  }
});

app.get("/api/security/access", requireLogin, async (req, res) => {
  try {
    const hasAccess = await checkDiscordSecurityAccess(
      req.session.user.discordId
    );

    return res.json({
      success: true,
      hasAccess
    });
  } catch (error) {
    console.error("[Security Access] Verification failed:", error);

    return res.status(503).json({
      success: false,
      hasAccess: false,
      message: "Security access verification unavailable"
    });
  }
});
app.get("/api/orders", requireLogin, (req, res) => {
  const orders = db.prepare(`
    SELECT order_number, items, total, discount, coupon_id, payment_method,
           status, ticket_channel_id, created_at
    FROM orders
    WHERE discord_id = ?
    ORDER BY id DESC
  `).all(req.session.user.discordId);

  res.json({
    success: true,
    orders: orders.map(order => ({
      ...order,
      items: JSON.parse(order.items)
    }))
  });
});


app.post("/api/orders", requireLogin, async (req, res) => {
  try {
    const { items, paymentMethod, couponCode } = req.body;
    console.log("[ORDER] Payment Method:", JSON.stringify(paymentMethod));

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Ø§Ù„Ø³Ù„Ø© ÙØ§Ø±ØºØ©"
      });
    }

    if (!["Visa", "PayPal", "Apple Pay", "Google Pay"].includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Ø·Ø±ÙŠÙ‚Ø© Ø§Ù„Ø¯ÙØ¹ ØºÙŠØ± ØµØ­ÙŠØ­Ø©"
      });
    }

    if (items.length > 50) {
      return res.status(400).json({
        success: false,
        message: "Ø¹Ø¯Ø¯ Ø§Ù„Ù…Ù†ØªØ¬Ø§Øª ØºÙŠØ± Ù…Ø³Ù…ÙˆØ­"
      });
    }

    const products = items.map(item => {
      if (!item || typeof item !== "object") {
        throw new Error("Invalid product data");
      }

      const productId = Number(item.id);
      const product = db.prepare("SELECT id, name, price FROM products WHERE id = ? AND active = 1").get(productId);
      const quantity = Number(item.quantity);

      if (!product || !Number.isFinite(Number(product.price))) {
        throw new Error("Unknown or unavailable product");
      }

      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        throw new Error("Invalid product quantity");
      }

      return {
        productId: product.id,
        name: product.name,
        price: Number(product.price),
        quantity
      };
    });

    const subtotal = Math.round(products.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
    let discount = 0;
    let coupon = null;
    if (couponCode && String(couponCode).trim()) {
      coupon = db.prepare(`SELECT * FROM coupons WHERE code = ? COLLATE NOCASE AND active = 1
        AND (expires_at IS NULL OR datetime(expires_at) > CURRENT_TIMESTAMP)
        AND (usage_limit IS NULL OR usage_count < usage_limit)`).get(String(couponCode).trim().slice(0, 40));
      if (!coupon) return res.status(400).json({ success: false, message: "Ø§Ù„ÙƒÙˆØ¨ÙˆÙ† ØºÙŠØ± ØµØ§Ù„Ø­ Ø£Ùˆ Ù…Ù†ØªÙ‡ÙŠ Ø£Ùˆ Ø§Ø³ØªÙÙ†ÙØ¯" });
      discount = coupon.discount_type === "percent" ? subtotal * coupon.discount_value / 100 : coupon.discount_value;
      discount = Math.min(subtotal, Math.round(discount * 100) / 100);
    }
    const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

    const orderNumber = "RVN-" + crypto.randomBytes(5).toString("hex").toUpperCase();
    const discordId = req.session.user.discordId;
    const createOrder = db.transaction(() => {
      const result = db.prepare(`INSERT INTO orders (order_number, discord_id, items, total, payment_method, discount, coupon_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(orderNumber, discordId, JSON.stringify(products), total, paymentMethod, discount, coupon?.id || null);
      if (coupon) {
        db.prepare("UPDATE coupons SET usage_count = usage_count + 1 WHERE id = ?").run(coupon.id);
        db.prepare("INSERT INTO coupon_redemptions (coupon_id, order_id, discord_id) VALUES (?, ?, ?)")
          .run(coupon.id, result.lastInsertRowid, discordId);
      }
    });
    createOrder();

    // Create Discord ticket
    try {
      const ticket = await createOrderTicket({
        orderNumber,
        discordId,
        items: products,
        subtotal,
        discount,
        total,
        couponCode: coupon?.code || null,
        paymentMethod
      });

      // Save ticket channel ID
      db.prepare(`
        UPDATE orders
        SET ticket_channel_id = ?
        WHERE order_number = ?
      `).run(ticket.id, orderNumber);

      return res.status(201).json({
        success: true,
        message: "<:emoji_39:1581917777814626334> ØªÙ… Ø¥Ù†Ø´Ø§Ø¡ Ø§Ù„Ø·Ù„Ø¨ ÙˆØ§Ù„ØªØ°ÙƒØ±Ø© Ø¨Ù†Ø¬Ø§Ø­",
        orderNumber,
        ticketChannelId: ticket.id,
        ticketUrl: `https://discord.com/channels/${process.env.GUILD_ID}/${ticket.id}`,
        subtotal,
        discount,
        total,
        paymentMethod,
        status: "pending"
      });

    } catch (ticketError) {
      console.error("Ticket creation failed:", ticketError);

      return res.status(502).json({
        success: false,
        message: "ØªÙ… Ø­ÙØ¸ Ø§Ù„Ø·Ù„Ø¨ <:emoji_39:1581917777814626334>ØŒ <:emoji_43:1581918059805933742>Ù„ÙƒÙ† ØªØ¹Ø°Ø± Ø¥Ù†Ø´Ø§Ø¡ ØªØ°ÙƒØ±Ø© Discord",
        orderNumber,
        ticketCreated: false
      });
    }

  } catch (error) {
    console.error("Order creation error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "<:emoji_34:1581917583429341244> ØªØ¹Ø°Ø± Ø¥Ù†Ø´Ø§Ø¡ Ø§Ù„Ø·Ù„Ø¨"
    });
  }
});



// Public catalogue. Only active products are exposed to the storefront.
app.get("/api/products", (req, res) => {
  const rows = db.prepare(`
    SELECT p.id, p.name, p.category, p.description, p.details, p.features, p.requirements,
           p.compatibility, p.image_url AS image, p.price, p.featured, p.sort_order,
           (SELECT version FROM product_versions v WHERE v.product_id = p.id ORDER BY v.id DESC LIMIT 1) AS latest_version,
           (SELECT changelog FROM product_versions v WHERE v.product_id = p.id ORDER BY v.id DESC LIMIT 1) AS latest_changelog
    FROM products p WHERE p.active = 1 ORDER BY p.featured DESC, p.sort_order ASC, p.id ASC
  `).all();
  res.json({ success: true, products: rows.map(row => ({
    ...row,
    features: JSON.parse(row.features || "[]"),
    requirements: JSON.parse(row.requirements || "[]")
  })) });
});

// Customer wishlist: tied to the authenticated Discord account.
app.get("/api/customer/wishlist", requireLogin, (req, res) => {
  const rows = db.prepare(`
    SELECT p.id, p.name, p.category, p.description, p.image_url AS image, p.price
    FROM wishlists w JOIN products p ON p.id = w.product_id
    WHERE w.discord_id = ? AND p.active = 1 ORDER BY w.created_at DESC
  `).all(req.session.user.discordId);
  res.json({ success: true, products: rows });
});

app.post("/api/customer/wishlist/:productId", requireLogin, (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isSafeInteger(productId) || productId < 1) return res.status(400).json({ success: false, message: "Invalid product" });
  const product = db.prepare("SELECT id FROM products WHERE id = ? AND active = 1").get(productId);
  if (!product) return res.status(404).json({ success: false, message: "Product not found" });
  db.prepare("INSERT OR IGNORE INTO wishlists (discord_id, product_id) VALUES (?, ?)").run(req.session.user.discordId, productId);
  res.status(201).json({ success: true });
});

app.delete("/api/customer/wishlist/:productId", requireLogin, (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isSafeInteger(productId) || productId < 1) return res.status(400).json({ success: false, message: "Invalid product" });
  db.prepare("DELETE FROM wishlists WHERE discord_id = ? AND product_id = ?").run(req.session.user.discordId, productId);
  res.json({ success: true });
});

// Public reviews are moderated and only visible after approval.
app.get("/api/products/:productId/reviews", (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isSafeInteger(productId) || productId < 1) return res.status(400).json({ success: false, message: "Invalid product" });
  const summary = db.prepare("SELECT COUNT(*) AS count, ROUND(AVG(rating), 1) AS average FROM product_reviews WHERE product_id = ? AND status = 'approved'").get(productId);
  const reviews = db.prepare("SELECT id, username, rating, title, body, created_at FROM product_reviews WHERE product_id = ? AND status = 'approved' ORDER BY created_at DESC LIMIT 30").all(productId);
  res.json({ success: true, summary, reviews });
});

// Reviews require an active license from a paid/completed order. One review per customer/product.
app.post("/api/customer/products/:productId/reviews", requireLogin, (req, res) => {
  const productId = Number(req.params.productId);
  const rating = Number(req.body?.rating);
  const title = String(req.body?.title || "").trim().slice(0, 80);
  const body = String(req.body?.body || "").trim().slice(0, 1200);
  if (!Number.isSafeInteger(productId) || productId < 1 || !Number.isInteger(rating) || rating < 1 || rating > 5 || body.length < 10) {
    return res.status(400).json({ success: false, message: "Ø£Ø¯Ø®Ù„ ØªÙ‚ÙŠÙŠÙ…Ø§Ù‹ Ù…Ù† 1 Ø¥Ù„Ù‰ 5 ÙˆÙ†ØµØ§Ù‹ Ù„Ø§ ÙŠÙ‚Ù„ Ø¹Ù† 10 Ø£Ø­Ø±Ù" });
  }
  const discordId = req.session.user.discordId;
  const eligible = db.prepare(`SELECT l.id FROM licenses l JOIN orders o ON o.id = l.order_id
    WHERE l.discord_id = ? AND l.product_id = ? AND l.status = 'active' AND o.status IN ('paid','completed') LIMIT 1`).get(discordId, productId);
  if (!eligible) return res.status(403).json({ success: false, message: "Ø§Ù„ØªÙ‚ÙŠÙŠÙ… Ù…ØªØ§Ø­ Ù„Ù„Ø¹Ù…Ù„Ø§Ø¡ Ø§Ù„Ø°ÙŠÙ† Ø§Ø´ØªØ±ÙˆØ§ Ø§Ù„Ù…Ù†ØªØ¬ ÙÙ‚Ø·" });
  try {
    db.prepare(`INSERT INTO product_reviews (product_id, discord_id, username, rating, title, body)
      VALUES (?, ?, ?, ?, ?, ?)`).run(productId, discordId, String(req.session.user.username || "Customer").slice(0, 80), rating, title, body);
    return res.status(201).json({ success: true, message: "ØªÙ… Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„ØªÙ‚ÙŠÙŠÙ… Ù„Ù„Ù…Ø±Ø§Ø¬Ø¹Ø© Ù‚Ø¨Ù„ Ù†Ø´Ø±Ù‡" });
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) return res.status(409).json({ success: false, message: "Ø³Ø¨Ù‚ Ø£Ù† Ø£Ø±Ø³Ù„Øª ØªÙ‚ÙŠÙŠÙ…Ø§Ù‹ Ù„Ù‡Ø°Ø§ Ø§Ù„Ù…Ù†ØªØ¬" });
    throw error;
  }
});

app.get("/api/admin/reviews", requireAdmin, (req, res) => {
  const status = ["pending", "approved", "rejected"].includes(req.query.status) ? req.query.status : "pending";
  const reviews = db.prepare(`SELECT r.*, p.name AS product_name FROM product_reviews r JOIN products p ON p.id = r.product_id WHERE r.status = ? ORDER BY r.created_at DESC LIMIT 200`).all(status);
  res.json({ success: true, reviews });
});

app.patch("/api/admin/reviews/:reviewId", requireAdmin, async (req, res) => {
  const reviewId = Number(req.params.reviewId);
  const status = req.body?.status;

  if (
    !Number.isSafeInteger(reviewId) ||
    reviewId < 1 ||
    !["approved", "rejected"].includes(status)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid review update"
    });
  }

  try {
    const review = db.prepare(`
      SELECT
        r.id,
        r.discord_id,
        r.username,
        r.rating,
        r.title,
        r.body,
        r.status,
        r.created_at,
        p.name AS product_name
      FROM product_reviews r
      JOIN products p ON p.id = r.product_id
      WHERE r.id = ?
    `).get(reviewId);

    if (!review) {
      return res.status(404).json({
        success: false,
        message: "Review not found"
      });
    }

    if (review.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "This review has already been moderated"
      });
    }

    if (status === "rejected") {
      const result = db.prepare(`
        UPDATE product_reviews
        SET status = 'rejected', updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'pending'
      `).run(reviewId);

      if (!result.changes) {
        return res.status(409).json({
          success: false,
          message: "Review status has changed"
        });
      }

      return res.json({ success: true, status: "rejected" });
    }

    const publishResult = await publishProductReview({
      reviewId: review.id,
      discordId: review.discord_id,
      username: review.username,
      productName: review.product_name,
      rating: review.rating,
      title: review.title,
      body: review.body,
      createdAt: review.created_at
    });

    const result = db.prepare(`
      UPDATE product_reviews
      SET status = 'approved', updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status = 'pending'
    `).run(reviewId);

    if (!result.changes) {
      return res.status(409).json({
        success: false,
        message: "Review was published, but its status changed. Please check Discord."
      });
    }

    return res.json({
      success: true,
      status: "approved",
      published: true,
      alreadyPublished: publishResult.alreadyPublished === true
    });
  } catch (error) {
    console.error("[Product Reviews] Moderation failed:", error);

    return res.status(502).json({
      success: false,
      message: "Could not publish the review to Discord. The review remains pending."
    });
  }
});

// Customer library: purchases, licenses and latest available product versions.
app.get("/api/customer/library", requireLogin, (req, res) => {
  const discordId = req.session.user.discordId;
  const orders = db.prepare(`
    SELECT order_number, items, total, discount, coupon_id, payment_method, status, created_at
    FROM orders WHERE discord_id = ? ORDER BY id DESC
  `).all(discordId).map(order => ({ ...order, items: JSON.parse(order.items) }));
  const licenses = db.prepare(`
    SELECT l.id, l.license_key, l.order_number, l.status, l.created_at,
           p.id AS product_id, p.name AS product_name,
           (SELECT version FROM product_versions v WHERE v.product_id = p.id
            ORDER BY v.id DESC LIMIT 1) AS latest_version,
           (SELECT COUNT(*) FROM downloads d WHERE d.license_id = l.id) AS download_count
    FROM licenses l JOIN products p ON p.id = l.product_id
    WHERE l.discord_id = ? ORDER BY l.id DESC
  `).all(discordId);
  res.json({ success: true, orders, licenses });
});

// Download access is tied to the signed-in Discord account, a paid order and an active license.
app.get("/api/customer/licenses/:licenseId/download", requireLogin, (req, res) => {
  const licenseId = Number(req.params.licenseId);
  if (!Number.isSafeInteger(licenseId) || licenseId < 1) {
    return res.status(400).json({ success: false, message: "Ù…Ø¹Ø±Ù‘Ù Ø§Ù„ØªØ±Ø®ÙŠØµ ØºÙŠØ± ØµØ­ÙŠØ­" });
  }
  const license = db.prepare(`
    SELECT l.id, l.discord_id, l.status, o.id AS order_id, o.status AS order_status,
           p.name AS product_name, v.id AS version_id, v.file_name, v.storage_name
    FROM licenses l
    JOIN orders o ON o.id = l.order_id
    JOIN products p ON p.id = l.product_id
    JOIN product_versions v ON v.product_id = p.id
    WHERE l.id = ? AND l.discord_id = ?
      AND l.status = 'active' AND o.status IN ('paid','completed')
    ORDER BY v.id DESC LIMIT 1
  `).get(licenseId, req.session.user.discordId);
  if (!license) {
    return res.status(403).json({ success: false, message: "Ù„Ø§ ÙŠÙˆØ¬Ø¯ Ø¥ØµØ¯Ø§Ø± Ù…ØªØ§Ø­ Ù„Ù‡Ø°Ø§ Ø§Ù„ØªØ±Ø®ÙŠØµ Ø£Ùˆ Ù„Ù… ÙŠØªÙ… ØªØ£ÙƒÙŠØ¯ Ø§Ù„Ø¯ÙØ¹" });
  }
  const safeName = path.basename(license.storage_name);
  const filePath = path.join(PRIVATE_DOWNLOADS, safeName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, message: "Ù…Ù„Ù Ø§Ù„Ù…Ù†ØªØ¬ ØºÙŠØ± Ù…ØªØ§Ø­ Ø­Ø§Ù„ÙŠØ§Ù‹" });
  }
  const ipHash = crypto.createHash("sha256").update(String(req.ip || "")).digest("hex");
  db.prepare(`INSERT INTO downloads (license_id, version_id, discord_id, ip_hash) VALUES (?, ?, ?, ?)`)
    .run(license.id, license.version_id, req.session.user.discordId, ipHash);
  res.download(filePath, path.basename(license.file_name));
});

app.post("/api/licenses/validate", requireLogin, (req, res) => {
  const licenseKey = String(req.body?.licenseKey || "").trim().toUpperCase();
  if (!licenseKey || licenseKey.length > 80) return res.status(400).json({ success: false, valid: false, message: "Ù…ÙØªØ§Ø­ Ø§Ù„ØªØ±Ø®ÙŠØµ ØºÙŠØ± ØµØ­ÙŠØ­" });
  const license = db.prepare(`SELECT l.license_key, l.status, l.order_number, p.name AS product_name, o.status AS order_status
    FROM licenses l JOIN products p ON p.id = l.product_id JOIN orders o ON o.id = l.order_id
    WHERE l.license_key = ? AND l.discord_id = ?`).get(licenseKey, req.session.user.discordId);
  const valid = Boolean(license && license.status === "active" && ["paid", "completed"].includes(license.order_status));
  res.json({ success: true, valid, product: valid ? license.product_name : null, orderNumber: valid ? license.order_number : null });
});

// Admin order list and payment confirmation. Confirmation is a deliberate admin action;
// no payment provider is simulated and pending orders never receive licenses automatically.
app.get("/api/admin/orders", requireAdmin, (req, res) => {
  const orders = db.prepare(`
    SELECT id, order_number, discord_id, items, total, payment_method, status,
           ticket_channel_id, created_at FROM orders ORDER BY id DESC LIMIT 500
  `).all().map(order => ({ ...order, items: JSON.parse(order.items) }));
  res.json({ success: true, orders });
});

app.post("/api/admin/orders/:orderNumber/confirm-payment", requireAdmin, (req, res) => {
  const { orderNumber } = req.params;
  const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 500) : "";
  const order = db.prepare("SELECT * FROM orders WHERE order_number = ?").get(orderNumber);
  if (!order) return res.status(404).json({ success: false, message: "Ø§Ù„Ø·Ù„Ø¨ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯" });
  if (["paid", "completed"].includes(order.status)) {
    return res.status(409).json({ success: false, message: "ØªÙ… ØªØ£ÙƒÙŠØ¯ Ø¯ÙØ¹ Ù‡Ø°Ø§ Ø§Ù„Ø·Ù„Ø¨ Ù…Ø³Ø¨Ù‚Ø§Ù‹" });
  }
  if (order.status !== "pending" && order.status !== "processing") {
    return res.status(409).json({ success: false, message: "Ø­Ø§Ù„Ø© Ø§Ù„Ø·Ù„Ø¨ Ù„Ø§ ØªØ³Ù…Ø­ Ø¨ØªØ£ÙƒÙŠØ¯ Ø§Ù„Ø¯ÙØ¹" });
  }
  const items = JSON.parse(order.items);
  const createLicenses = db.transaction(() => {
    db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(order.id);
    db.prepare(`INSERT INTO payment_confirmations (order_id, confirmed_by, note) VALUES (?, ?, ?)`)
      .run(order.id, req.session.user.discordId, note);
    const insert = db.prepare(`
      INSERT INTO licenses (license_key, order_id, order_number, discord_id, product_id)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const item of items) {
      const productId = Number(item.productId || Object.keys(PRODUCT_IDS).find(id => PRODUCT_IDS[id] === item.name));
      if (!Number.isSafeInteger(productId) || !db.prepare("SELECT id FROM products WHERE id = ?").get(productId)) continue;
      const qty = Math.max(1, Math.min(20, Number(item.quantity) || 1));
      for (let i = 0; i < qty; i += 1) {
        const key = `VLS-${crypto.randomBytes(16).toString("hex").toUpperCase()}`;
        insert.run(key, order.id, order.order_number, order.discord_id, productId);
      }
    }
  });
  try {
    createLicenses();
    return res.json({ success: true, message: "ØªÙ… ØªØ£ÙƒÙŠØ¯ Ø§Ù„Ø¯ÙØ¹ ÙˆØ¥Ù†Ø´Ø§Ø¡ Ø§Ù„ØªØ±Ø§Ø®ÙŠØµ", orderNumber, licensesCreated: db.prepare("SELECT COUNT(*) AS count FROM licenses WHERE order_id = ?").get(order.id).count });
  } catch (error) {
    console.error("Payment confirmation failed:", error);
    return res.status(500).json({ success: false, message: "ØªØ¹Ø°Ø± ØªØ£ÙƒÙŠØ¯ Ø§Ù„Ø¯ÙØ¹" });
  }
});

// Admin license and OneSync management.

// List all licenses and their linked OneSync identifiers.
app.get("/api/admin/licenses", requireAdmin, (req, res) => {
  try {
    const licenses = db.prepare(`
      SELECT
        l.id,
        l.license_key,
        l.order_number,
        l.discord_id,
        l.product_id,
        l.status,
        l.created_at,
        p.name AS product_name,
        u.username AS customer_name,
        (
          SELECT COUNT(*)
          FROM license_onesync oi
          WHERE oi.license_id = l.id
        ) AS onesync_count
      FROM licenses l
      JOIN products p ON p.id = l.product_id
      LEFT JOIN users u ON u.discord_id = l.discord_id
      ORDER BY l.id DESC
    `).all();

    const identifiers = db.prepare(`
      SELECT id, license_id, onesync_id, created_at, updated_at
      FROM license_onesync
      ORDER BY id ASC
    `).all();

    const byLicense = new Map();

    for (const item of identifiers) {
      if (!byLicense.has(item.license_id)) {
        byLicense.set(item.license_id, []);
      }

      byLicense.get(item.license_id).push(item);
    }

    res.json({
      success: true,
      licenses: licenses.map(license => ({
        ...license,
        onesync_ids: byLicense.get(license.id) || []
      }))
    });
  } catch (error) {
    console.error("Admin license list failed:", error);
    res.status(500).json({
      success: false,
      message: "Could not load licenses."
    });
  }
});

// Add a OneSync identifier to a license.
app.post("/api/admin/licenses/:licenseId/onesync", requireAdmin, (req, res) => {
  const licenseId = Number(req.params.licenseId);
  const onesyncId = String(req.body?.onesyncId ?? "").trim();

  if (!Number.isSafeInteger(licenseId) || licenseId < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid license ID."
    });
  }

  if (!onesyncId || onesyncId.length > 200) {
    return res.status(400).json({
      success: false,
      message: "OneSync identifier must contain 1 to 200 characters."
    });
  }

  const license = db.prepare(
    "SELECT id FROM licenses WHERE id = ?"
  ).get(licenseId);

  if (!license) {
    return res.status(404).json({
      success: false,
      message: "License not found."
    });
  }

  try {
    const result = db.prepare(`
      INSERT INTO license_onesync (license_id, onesync_id)
      VALUES (?, ?)
    `).run(licenseId, onesyncId);

    const identifier = db.prepare(`
      SELECT id, license_id, onesync_id, created_at, updated_at
      FROM license_onesync
      WHERE id = ?
    `).get(result.lastInsertRowid);

    res.status(201).json({
      success: true,
      identifier
    });
  } catch (error) {
    if (String(error.code || "").includes("CONSTRAINT")) {
      return res.status(409).json({
        success: false,
        message: "This identifier is already linked to this license."
      });
    }

    console.error("OneSync identifier creation failed:", error);
    res.status(500).json({
      success: false,
      message: "Could not add OneSync identifier."
    });
  }
});

// Edit an existing OneSync identifier.
app.patch("/api/admin/licenses/onesync/:id", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const onesyncId = String(req.body?.onesyncId ?? "").trim();

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid identifier ID."
    });
  }

  if (!onesyncId || onesyncId.length > 200) {
    return res.status(400).json({
      success: false,
      message: "OneSync identifier must contain 1 to 200 characters."
    });
  }

  const existing = db.prepare(
    "SELECT id FROM license_onesync WHERE id = ?"
  ).get(id);

  if (!existing) {
    return res.status(404).json({
      success: false,
      message: "OneSync identifier not found."
    });
  }

  try {
    db.prepare(`
      UPDATE license_onesync
      SET onesync_id = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(onesyncId, id);

    const identifier = db.prepare(`
      SELECT id, license_id, onesync_id, created_at, updated_at
      FROM license_onesync
      WHERE id = ?
    `).get(id);

    res.json({
      success: true,
      identifier
    });
  } catch (error) {
    if (String(error.code || "").includes("CONSTRAINT")) {
      return res.status(409).json({
        success: false,
        message: "This identifier is already linked to this license."
      });
    }

    console.error("OneSync identifier update failed:", error);
    res.status(500).json({
      success: false,
      message: "Could not update OneSync identifier."
    });
  }
});

// Delete a OneSync identifier.
app.delete("/api/admin/licenses/onesync/:id", requireAdmin, (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({
      success: false,
      message: "Invalid identifier ID."
    });
  }

  const result = db.prepare(
    "DELETE FROM license_onesync WHERE id = ?"
  ).run(id);

  if (!result.changes) {
    return res.status(404).json({
      success: false,
      message: "OneSync identifier not found."
    });
  }

  res.json({ success: true });
});

// Admin product management.
app.get("/api/admin/products", requireAdmin, (req, res) => {
  const products = db.prepare("SELECT * FROM products ORDER BY id DESC").all();
  res.json({ success: true, products: products.map(p => ({ ...p, features: JSON.parse(p.features || "[]"), requirements: JSON.parse(p.requirements || "[]") })) });
});

app.post("/api/admin/products", requireAdmin, (req, res) => {
  const body = req.body || {};
  const name = String(body.name || "").trim().slice(0, 100);
  const category = String(body.category || "General").trim().slice(0, 60);
  const price = Number(body.price);
  if (!name || !category || !Number.isFinite(price) || price < 0 || price > 100000) {
    return res.status(400).json({ success: false, message: "Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ù…Ù†ØªØ¬ ØºÙŠØ± ØµØ­ÙŠØ­Ø©" });
  }
  try {
    const result = db.prepare(`INSERT INTO products (name, category, description, details, features, requirements, compatibility, image_url, price, active, featured)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(name, category, String(body.description || "").slice(0, 1000), String(body.details || "").slice(0, 5000),
        JSON.stringify(Array.isArray(body.features) ? body.features.slice(0, 30) : []),
        JSON.stringify(Array.isArray(body.requirements) ? body.requirements.slice(0, 30) : []),
        String(body.compatibility || "").slice(0, 500), String(body.image || "").slice(0, 500), price,
        body.active === false ? 0 : 1, body.featured ? 1 : 0);
    res.status(201).json({ success: true, productId: result.lastInsertRowid });
  } catch (error) {
    res.status(409).json({ success: false, message: "Ø§Ø³Ù… Ø§Ù„Ù…Ù†ØªØ¬ Ù…Ø³ØªØ®Ø¯Ù… Ø¨Ø§Ù„ÙØ¹Ù„ Ø£Ùˆ ØªØ¹Ø°Ø± Ø­ÙØ¸Ù‡" });
  }
});

app.patch("/api/admin/products/:productId", requireAdmin, (req, res) => {
  const id = Number(req.params.productId);
  const body = req.body || {};
  const current = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  if (!current) return res.status(404).json({ success: false, message: "Ø§Ù„Ù…Ù†ØªØ¬ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯" });
  const name = String(body.name ?? current.name).trim().slice(0, 100);
  const category = String(body.category ?? current.category).trim().slice(0, 60);
  const price = Number(body.price ?? current.price);
  if (!name || !category || !Number.isFinite(price) || price < 0 || price > 100000) {
    return res.status(400).json({ success: false, message: "Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ù…Ù†ØªØ¬ ØºÙŠØ± ØµØ­ÙŠØ­Ø©" });
  }
  try {
    db.prepare(`UPDATE products SET name=?, category=?, description=?, details=?, features=?, requirements=?, compatibility=?, image_url=?, price=?, active=?, featured=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(name, category, String(body.description ?? current.description).slice(0,1000), String(body.details ?? current.details).slice(0,5000),
        JSON.stringify(Array.isArray(body.features) ? body.features.slice(0,30) : JSON.parse(current.features || "[]")),
        JSON.stringify(Array.isArray(body.requirements) ? body.requirements.slice(0,30) : JSON.parse(current.requirements || "[]")),
        String(body.compatibility ?? current.compatibility).slice(0,500), String(body.image ?? current.image_url).slice(0,500), price,
        body.active === undefined ? current.active : (body.active ? 1 : 0), body.featured === undefined ? current.featured : (body.featured ? 1 : 0), id);
    res.json({ success: true });
  } catch (error) {
    res.status(409).json({ success: false, message: "ØªØ¹Ø°Ø± ØªØ­Ø¯ÙŠØ« Ø§Ù„Ù…Ù†ØªØ¬" });
  }
});


app.delete("/api/admin/products/:productId", requireAdmin, (req, res) => {
  const id = Number(req.params.productId);
  const result = db.prepare("UPDATE products SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);
  if (!result.changes) return res.status(404).json({ success: false, message: "Ø§Ù„Ù…Ù†ØªØ¬ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯" });
  res.json({ success: true, message: "ØªÙ… Ø¥Ø®ÙØ§Ø¡ Ø§Ù„Ù…Ù†ØªØ¬ Ù…Ù† Ø§Ù„Ù…ØªØ¬Ø± Ù…Ø¹ Ø§Ù„Ø§Ø­ØªÙØ§Ø¸ Ø¨Ø³Ø¬Ù„Ø§ØªÙ‡" });
});

app.get("/api/admin/products/:productId/versions", requireAdmin, (req, res) => {
  const versions = db.prepare(`SELECT id, product_id, version, changelog, file_name, file_size, sha256, created_at
    FROM product_versions WHERE product_id = ? ORDER BY id DESC`).all(Number(req.params.productId));
  res.json({ success: true, versions });
});

app.get("/api/admin/coupons", requireAdmin, (req, res) => {
  res.json({ success: true, coupons: db.prepare("SELECT * FROM coupons ORDER BY id DESC").all() });
});

app.post("/api/admin/coupons", requireAdmin, (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40);
  const discountType = req.body?.discountType;
  const discountValue = Number(req.body?.discountValue);
  const usageLimit = req.body?.usageLimit == null || req.body.usageLimit === "" ? null : Number(req.body.usageLimit);
  const expiresAt = req.body?.expiresAt ? String(req.body.expiresAt).slice(0, 30) : null;
  if (!code || !["percent", "fixed"].includes(discountType) || !Number.isFinite(discountValue) || discountValue <= 0 || (discountType === "percent" && discountValue > 100) || (usageLimit !== null && (!Number.isInteger(usageLimit) || usageLimit < 1))) {
    return res.status(400).json({ success: false, message: "Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„ÙƒÙˆØ¨ÙˆÙ† ØºÙŠØ± ØµØ­ÙŠØ­Ø©" });
  }
  try {
    const result = db.prepare("INSERT INTO coupons (code, discount_type, discount_value, expires_at, usage_limit) VALUES (?, ?, ?, ?, ?)")
      .run(code, discountType, discountValue, expiresAt, usageLimit);
    res.status(201).json({ success: true, couponId: result.lastInsertRowid });
  } catch {
    res.status(409).json({ success: false, message: "Ø±Ù…Ø² Ø§Ù„ÙƒÙˆØ¨ÙˆÙ† Ù…Ø³ØªØ®Ø¯Ù… Ù…Ø³Ø¨Ù‚Ø§Ù‹" });
  }
});

app.patch("/api/admin/coupons/:couponId", requireAdmin, (req, res) => {
  const id = Number(req.params.couponId);
  const active = req.body?.active ? 1 : 0;
  const result = db.prepare("UPDATE coupons SET active = ? WHERE id = ?").run(active, id);
  if (!result.changes) return res.status(404).json({ success: false, message: "Ø§Ù„ÙƒÙˆØ¨ÙˆÙ† ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯" });
  res.json({ success: true });
});

// Upload a ZIP as the raw request body. Files stay outside the public web root.
app.post("/api/admin/products/:productId/versions", requireAdmin,
  express.raw({ type: ["application/zip", "application/octet-stream"], limit: "100mb" }),
  (req, res) => {
    const productId = Number(req.params.productId);
    const product = db.prepare("SELECT id FROM products WHERE id = ?").get(productId);
    if (!product) return res.status(404).json({ success: false, message: "Ø§Ù„Ù…Ù†ØªØ¬ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯" });
    if (!Buffer.isBuffer(req.body) || req.body.length < 4 || req.body.length > 100 * 1024 * 1024) {
      return res.status(400).json({ success: false, message: "Ù…Ù„Ù ZIP ØºÙŠØ± ØµØ§Ù„Ø­ Ø£Ùˆ ÙŠØªØ¬Ø§ÙˆØ² 100MB" });
    }
    let submittedName = String(req.headers["x-file-name"] || "product.zip");
    try { submittedName = decodeURIComponent(submittedName); } catch { /* retain safe fallback */ }
    const originalName = path.basename(submittedName).replace(/[\\/\0]/g, "_").slice(0, 150);
    if (!originalName.toLowerCase().endsWith(".zip")) return res.status(400).json({ success: false, message: "ÙŠØ³Ù…Ø­ Ø¨Ù…Ù„ÙØ§Øª ZIP ÙÙ‚Ø·" });
    if (!(req.body[0] === 0x50 && req.body[1] === 0x4b && [0x03, 0x05, 0x07].includes(req.body[2]))) {
      return res.status(400).json({ success: false, message: "Ù…Ø­ØªÙˆÙ‰ Ø§Ù„Ù…Ù„Ù Ù„ÙŠØ³ Ø£Ø±Ø´ÙŠÙ ZIP ØµØ§Ù„Ø­Ø§Ù‹" });
    }
    const version = String(req.headers["x-version"] || "").trim().slice(0, 40);
    if (!/^[0-9A-Za-z][0-9A-Za-z._+-]{0,39}$/.test(version)) return res.status(400).json({ success: false, message: "Ø±Ù‚Ù… Ø§Ù„Ø¥ØµØ¯Ø§Ø± Ù…Ø·Ù„ÙˆØ¨ ÙˆØ¨ØµÙŠØºØ© ØµØ­ÙŠØ­Ø©" });
    const changelog = String(req.headers["x-changelog"] || "").slice(0, 2000);
    const storageName = `${crypto.randomUUID()}.zip`;
    const filePath = path.join(PRIVATE_DOWNLOADS, storageName);
    fs.writeFileSync(filePath, req.body, { flag: "wx", mode: 0o600 });
    const sha256 = crypto.createHash("sha256").update(req.body).digest("hex");
    try {
      const result = db.prepare(`INSERT INTO product_versions (product_id, version, changelog, file_name, storage_name, file_size, sha256, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(productId, version, changelog, originalName, storageName, req.body.length, sha256, req.session.user.discordId);
      return res.status(201).json({ success: true, versionId: result.lastInsertRowid, version, sha256 });
    } catch (error) {
      fs.unlinkSync(filePath);
      return res.status(409).json({ success: false, message: "Ø±Ù‚Ù… Ø§Ù„Ø¥ØµØ¯Ø§Ø± Ù…ÙˆØ¬ÙˆØ¯ Ù…Ø³Ø¨Ù‚Ø§Ù‹ Ø£Ùˆ ØªØ¹Ø°Ø± Ø­ÙØ¸Ù‡" });
    }
  }
);

app.get("/api/admin/analytics", requireAdmin, (req, res) => {
  const totals = db.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(total),0) AS order_value FROM orders`).get();
  const paid = db.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(total),0) AS revenue FROM orders WHERE status IN ('paid','completed')`).get();
  const customers = db.prepare("SELECT COUNT(DISTINCT discord_id) AS count FROM orders").get().count;
  const licenses = db.prepare("SELECT COUNT(*) AS count FROM licenses").get().count;
  res.json({ success: true, totals, paid, customers, licenses });
});


// Discord OAuth2 - Start Login
app.get("/auth/discord", (req, res) => {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const redirectUri = process.env.DISCORD_CALLBACK_URL;

  console.log(
    "[OAuth] Redirect URI:",
    JSON.stringify(redirectUri)
  );

  if (!clientId || !redirectUri) {
    return res.status(500).send("Discord OAuth2 is not configured");
  }

  const state = crypto.randomBytes(24).toString("hex");
  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "identify",
    state
  });

  res.redirect(
    `https://discord.com/oauth2/authorize?${params.toString()}`
  );
});

// Discord OAuth2 - Callback
app.get("/auth/discord/callback", async (req, res) => {
  try {
    if (req.query.error) {
      return res.status(400).send("Discord login was cancelled");
    }

    const { code, state } = req.query;

    if (
      !code ||
      !state ||
      !req.session.oauthState ||
      state !== req.session.oauthState
    ) {
      return res.status(400).send("Invalid OAuth2 state");
    }

    delete req.session.oauthState;

    const tokenResponse = await fetch(
      "https://discord.com/api/v10/oauth2/token",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          client_id: process.env.DISCORD_CLIENT_ID,
          client_secret: process.env.DISCORD_CLIENT_SECRET,
          grant_type: "authorization_code",
          code,
          redirect_uri: process.env.DISCORD_CALLBACK_URL
        })
      }
    );

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error("Discord token exchange failed:", tokenData.error);
      return res.status(401).send("Discord authentication failed");
    }

    const userResponse = await fetch(
      "https://discord.com/api/v10/users/@me",
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`
        }
      }
    );

    const discordUser = await userResponse.json();

    if (!userResponse.ok || !discordUser.id) {
      return res.status(401).send("Could not retrieve Discord account");
    }

    const avatar = discordUser.avatar
      ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
      : null;

    db.prepare(`
      INSERT INTO users (discord_id, username, avatar)
      VALUES (?, ?, ?)
      ON CONFLICT(discord_id)
      DO UPDATE SET
        username = excluded.username,
        avatar = excluded.avatar
    `).run(
      discordUser.id,
      discordUser.global_name || discordUser.username,
      avatar
    );

    await new Promise((resolve, reject) => {
      req.session.regenerate(error => {
        if (error) reject(error);
        else resolve();
      });
    });

    req.session.user = {
      discordId: discordUser.id,
      username: discordUser.global_name || discordUser.username,
      avatar
    };

    res.redirect(process.env.CLIENT_URL || "http://localhost:5173");
  } catch (error) {
    console.error("Discord OAuth2 error:", error);
    res.status(500).send("An error occurred during Discord login");
  }
});

app.post("/auth/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        success: false,
        message: "<:emoji_34:1581917583429341244> ØªØ¹Ø°Ø± ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø®Ø±ÙˆØ¬"
      });
    }

    res.clearCookie("connect.sid", {
      path: "/"
    });

    res.json({
      success: true,
      message: "<:emoji_39:1581917777814626334> ØªÙ… ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø®Ø±ÙˆØ¬"
    });
  });
});


app.post(
  "/api/admin/orders/:orderNumber/retry-ticket",
  requireAdmin,
  async (req, res) => {
    try {
      const { orderNumber } = req.params;

      if (!/^RVN-[A-F0-9]{10}$/.test(orderNumber)) {
        return res.status(400).json({
          success: false,
          message: "Ø±Ù‚Ù… Ø§Ù„Ø·Ù„Ø¨ ØºÙŠØ± ØµØ­ÙŠØ­"
        });
      }

      const order = db.prepare(`
        SELECT order_number, discord_id, items, total, discount,
               payment_method, ticket_channel_id
        FROM orders
        WHERE order_number = ?
      `).get(orderNumber);

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Ø§Ù„Ø·Ù„Ø¨ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯"
        });
      }

      if (order.ticket_channel_id) {
        return res.status(409).json({
          success: false,
          message: "Ø§Ù„Ø·Ù„Ø¨ Ù…Ø±ØªØ¨Ø· Ø¨Ù‚Ù†Ø§Ø© Ø¨Ø§Ù„ÙØ¹Ù„",
          ticketChannelId: order.ticket_channel_id
        });
      }

      const retryItems = JSON.parse(order.items);

      if (!Array.isArray(retryItems) || retryItems.length === 0) {
        throw new Error("Stored order items are invalid.");
      }

      const subtotal = Math.round(
        retryItems.reduce(
          (sum, item) => sum + Number(item.price) * Number(item.quantity),
          0
        ) * 100
      ) / 100;

      const discount = Math.round(
        Number(order.discount || 0) * 100
      ) / 100;

      const ticket = await createOrderTicket({
        orderNumber: order.order_number,
        discordId: order.discord_id,
        items: retryItems,
        subtotal,
        discount,
        total: Number(order.total),
        paymentMethod: order.payment_method
      });

      const update = db.prepare(`
        UPDATE orders
        SET ticket_channel_id = ?
        WHERE order_number = ?
          AND ticket_channel_id IS NULL
      `).run(ticket.id, orderNumber);

      if (update.changes === 0) {
        return res.status(409).json({
          success: false,
          message: "<:emoji_39:1581917777814626334> ØªÙ… Ø±Ø¨Ø· Ø§Ù„Ø·Ù„Ø¨ Ø¨Ù‚Ù†Ø§Ø© Ø£Ø®Ø±Ù‰ Ø¨Ø§Ù„ÙØ¹Ù„",
          ticketChannelId: ticket.id
        });
      }

      return res.json({
        success: true,
        message: "<:emoji_39:1581917777814626334> ØªÙ… Ø¥Ù†Ø´Ø§Ø¡ ØªØ°ÙƒØ±Ø© Ø§Ù„Ø·Ù„Ø¨ ÙˆØ±Ø¨Ø·Ù‡Ø§ Ø¨Ù†Ø¬Ø§Ø­",
        orderNumber,
        ticketChannelId: ticket.id,
        ticketUrl:
          `https://discord.com/channels/${process.env.GUILD_ID}/${ticket.id}`
      });

    } catch (error) {
      console.error("Order ticket retry failed:", error);

      return res.status(502).json({
        success: false,
        message: "<:emoji_34:1581917583429341244> ØªØ¹Ø°Ø±Øª Ø¥Ø¹Ø§Ø¯Ø© Ø¥Ù†Ø´Ø§Ø¡ ØªØ°ÙƒØ±Ø© Ø§Ù„Ø·Ù„Ø¨"
      });
    }
  }
);



// ================= SECURITY CENTER API =================

// List security events. IP addresses are deliberately excluded.
app.get("/api/security/events", requireSecurityAccess, (req, res) => {
  try {
    const allowedStatuses = ["pending", "approved", "rejected"];
    const requestedStatus = String(req.query.status || "pending");

    if (!allowedStatuses.includes(requestedStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid security event status."
      });
    }

    const limit = Math.min(
      Math.max(Number.parseInt(req.query.limit, 10) || 50, 1),
      100
    );

    const events = db.prepare(`
      SELECT
        e.id,
        e.discord_id,
        e.username,
        e.event_type,
        e.description,
        e.severity,
        e.review_status,
        e.created_at,
        e.reviewed_at,
        e.reviewed_by,
        r.decision,
        r.decided_at,
        r.published_at,
        r.discord_message_id
      FROM security_events e
      LEFT JOIN security_alert_reviews r
        ON r.event_id = e.id
      WHERE e.review_status = ?
      ORDER BY
        CASE e.severity
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          ELSE 4
        END,
        e.created_at DESC
      LIMIT ?
    `).all(requestedStatus, limit);

    return res.json({
      success: true,
      events
    });
  } catch (error) {
    console.error("[Security Events] List failed:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load security events."
    });
  }
});


// Event details and audit history. Never return the IP address.
app.get("/api/security/events/:eventId", requireSecurityAccess, (req, res) => {
  try {
    const eventId = Number(req.params.eventId);

    if (!Number.isSafeInteger(eventId) || eventId < 1) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID."
      });
    }

    const event = db.prepare(`
      SELECT
        id,
        discord_id,
        username,
        event_type,
        description,
        severity,
        review_status,
        created_at,
        reviewed_at,
        reviewed_by
      FROM security_events
      WHERE id = ?
    `).get(eventId);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Security event not found."
      });
    }

    const review = db.prepare(`
      SELECT
        decision,
        decided_by,
        decided_at,
        published_at,
        discord_message_id
      FROM security_alert_reviews
      WHERE event_id = ?
    `).get(eventId) || null;

    const audit = db.prepare(`
      SELECT
        actor_discord_id,
        action,
        notes,
        created_at
      FROM security_audit_log
      WHERE event_id = ?
      ORDER BY created_at DESC
      LIMIT 100
    `).all(eventId);

    return res.json({
      success: true,
      event,
      review,
      audit
    });
  } catch (error) {
    console.error("[Security Events] Details failed:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load security event."
    });
  }
});


// Approve or reject an event.
// An approved event can be retried if Discord publishing previously failed.
app.post(
  "/api/security/events/:eventId/review",
  requireSecurityAccess,
  async (req, res) => {
    const eventId = Number(req.params.eventId);
    const decision = req.body?.decision;
    const actorId = req.session.user.discordId;

    if (!Number.isSafeInteger(eventId) || eventId < 1) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID."
      });
    }

    if (!["approved", "rejected"].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "Decision must be approved or rejected."
      });
    }

    try {
      const event = db.prepare(`
        SELECT id, event_type, review_status
        FROM security_events
        WHERE id = ?
      `).get(eventId);

      if (!event) {
        return res.status(404).json({
          success: false,
          message: "Security event not found."
        });
      }

      const currentReview = db.prepare(`
        SELECT decision, published_at
        FROM security_alert_reviews
        WHERE event_id = ?
      `).get(eventId);

      if (currentReview?.decision === "rejected") {
        return res.status(409).json({
          success: false,
          message: "This event has already been rejected."
        });
      }

      if (
        currentReview?.decision === "approved" &&
        decision === "rejected"
      ) {
        return res.status(409).json({
          success: false,
          message: "An approved decision cannot be changed to rejected."
        });
      }

      if (
        currentReview?.decision === "approved" &&
        currentReview.published_at
      ) {
        return res.status(409).json({
          success: false,
          message: "This event has already been published."
        });
      }

      if (
        !currentReview &&
        event.review_status !== "pending"
      ) {
        return res.status(409).json({
          success: false,
          message: "This event is not awaiting review."
        });
      }

      const now = new Date().toISOString();

      if (!currentReview) {
        const transaction = db.transaction(() => {
          db.prepare(`
            INSERT INTO security_alert_reviews
              (event_id, decision, decided_by, decided_at)
            VALUES (?, ?, ?, ?)
          `).run(eventId, decision, actorId, now);

          db.prepare(`
            UPDATE security_events
            SET review_status = ?,
                reviewed_at = ?,
                reviewed_by = ?
            WHERE id = ?
          `).run(decision, now, actorId, eventId);

          db.prepare(`
            INSERT INTO security_audit_log
              (event_id, actor_discord_id, action, notes)
            VALUES (?, ?, ?, ?)
          `).run(
            eventId,
            actorId,
            decision,
            "Security event review decision recorded."
          );
        });

        transaction();
      }

      if (decision === "rejected") {
        return res.json({
          success: true,
          decision: "rejected",
          published: false
        });
      }

      // Publish only a neutral event category through the local bot bridge.
      const secret = process.env.VOIDLINESTUDIO_BRIDGE_SECRET;

      if (typeof secret !== "string" || secret.length < 32) {
        return res.status(503).json({
          success: false,
          decision: "approved",
          published: false,
          message: "The event was approved, but the bot bridge is not configured. Retry later."
        });
      }

      let bridgeResponse;

      try {
        bridgeResponse = await fetch(
          "http://127.0.0.1:3101/security/publish-alert",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-voidlinestudio-secret": secret
            },
            body: JSON.stringify({
              eventId,
              eventType: event.event_type
            }),
            signal: AbortSignal.timeout(10000)
          }
        );
      } catch (bridgeError) {
        console.error("[Security Publish] Bridge unavailable.");

        return res.status(502).json({
          success: false,
          decision: "approved",
          published: false,
          retryable: true,
          message: "Approved, but Discord publishing failed. You can retry."
        });
      }

      let bridgeResult;

      try {
        bridgeResult = await bridgeResponse.json();
      } catch {
        bridgeResult = null;
      }

      if (
        !bridgeResponse.ok ||
        bridgeResult?.success !== true
      ) {
        console.error(
          "[Security Publish] Bridge returned an unsuccessful response:",
          bridgeResponse.status
        );

        return res.status(502).json({
          success: false,
          decision: "approved",
          published: false,
          retryable: true,
          message: "Approved, but Discord publishing failed. You can retry."
        });
      }

      const publishedAt = new Date().toISOString();
      const messageId =
        typeof bridgeResult.messageId === "string"
          ? bridgeResult.messageId
          : null;

      const finishTransaction = db.transaction(() => {
        db.prepare(`
          UPDATE security_alert_reviews
          SET published_at = ?,
              discord_message_id = ?
          WHERE event_id = ?
            AND decision = 'approved'
        `).run(publishedAt, messageId, eventId);

        db.prepare(`
          INSERT INTO security_audit_log
            (event_id, actor_discord_id, action, notes)
          VALUES (?, ?, ?, ?)
        `).run(
          eventId,
          actorId,
          "published",
          "Neutral security notice sent through Discord bridge."
        );
      });

      finishTransaction();

      return res.json({
        success: true,
        decision: "approved",
        published: true,
        alreadyPublished: bridgeResult.alreadyPublished === true,
        messageId
      });

    } catch (error) {
      console.error("[Security Review] Failed:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to process security review."
      });
    }
  }
);

// ================= END SECURITY CENTER API =================

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log(`VoidlineStudio API running on http://localhost:${PORT}`);
});
