import db from '../../database.js';

const insertInvoice = db.prepare(`
  INSERT INTO invoices (
    guild_id, customer_id, created_by, subtotal_cents, discount_cents,
    total_cents, currency, status, notes, payment_method, order_number
  ) VALUES (?, ?, ?, ?, ?, ?, 'USD', 'unpaid', ?, ?, ?)
`);

const updateInvoiceNumber = db.prepare(
  'UPDATE invoices SET invoice_number = ? WHERE id = ?'
);

const insertItem = db.prepare(`
  INSERT INTO invoice_items (
    invoice_id, product_name, quantity, unit_price_cents, total_cents
  ) VALUES (?, ?, ?, ?, ?)
`);

const createInvoiceTransaction = db.transaction(data => {
  const result = insertInvoice.run(
    data.guildId,
    data.customerId,
    data.createdBy,
    data.subtotalCents,
    data.discountCents,
    data.totalCents,
    data.notes || null,
    data.paymentMethod || null,
    data.orderNumber || null
  );

  const id = Number(result.lastInsertRowid);
  updateInvoiceNumber.run(`INV-${String(id).padStart(4, '0')}`, id);

  for (const item of data.items) {
    insertItem.run(
      id,
      item.name.trim(),
      item.quantity,
      item.unitPriceCents,
      item.quantity * item.unitPriceCents
    );
  }

  return id;
});

function validateItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
    throw new Error('Invoice must contain between 1 and 50 items.');
  }

  for (const item of items) {
    if (
      !item ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      item.name.trim().length > 150 ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 100000 ||
      !Number.isSafeInteger(item.unitPriceCents) ||
      item.unitPriceCents < 0
    ) {
      throw new Error('Invalid invoice item.');
    }

    if (!Number.isSafeInteger(item.quantity * item.unitPriceCents)) {
      throw new Error('Invoice item total is too large.');
    }
  }
}

export function createInvoice(data) {
  if (!data.guildId || !data.customerId || !data.createdBy) {
    throw new Error('Missing required invoice information.');
  }

  validateItems(data.items);

  if (
    data.paymentMethod != null &&
    !['Visa', 'PayPal', 'Apple Pay', 'Google Pay'].includes(data.paymentMethod)
  ) {
    throw new Error('Invalid payment method.');
  }

  const subtotalCents = data.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceCents,
    0
  );

  if (!Number.isSafeInteger(subtotalCents)) {
    throw new Error('Invoice subtotal is too large.');
  }

  const discountCents = data.discountCents ?? 0;
  if (
    !Number.isSafeInteger(discountCents) ||
    discountCents < 0 ||
    discountCents > subtotalCents
  ) {
    throw new Error('Invalid discount.');
  }

  return createInvoiceTransaction({
    ...data,
    subtotalCents,
    discountCents,
    totalCents: subtotalCents - discountCents
  });
}

export function getInvoice(invoiceId, guildId) {
  const invoice = db.prepare(`
    SELECT * FROM invoices WHERE id = ? AND guild_id = ?
  `).get(invoiceId, guildId);

  if (!invoice) return null;

  const items = db.prepare(`
    SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id
  `).all(invoiceId);

  return { ...invoice, items };
}

export function getInvoiceByOrderNumber(orderNumber, guildId) {
  const invoice = db.prepare(`
    SELECT * FROM invoices WHERE order_number = ? AND guild_id = ?
  `).get(orderNumber, guildId);

  return invoice ? getInvoice(invoice.id, guildId) : null;
}

function moneyToCents(value, fieldName) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > Number.MAX_SAFE_INTEGER / 100) {
    throw new Error(`Invalid ${fieldName}.`);
  }
  const cents = Math.round(number * 100);
  if (!Number.isSafeInteger(cents)) throw new Error(`Invalid ${fieldName}.`);
  return cents;
}

function normalizeOrder(order) {
  if (
    !order ||
    typeof order.orderNumber !== 'string' ||
    !/^RVN-[A-F0-9]{10}$/.test(order.orderNumber) ||
    typeof order.guildId !== 'string' ||
    typeof order.discordId !== 'string' ||
    !/^\d{17,20}$/.test(order.discordId) ||
    !['Visa', 'PayPal', 'Apple Pay', 'Google Pay'].includes(order.paymentMethod) ||
    !Array.isArray(order.items) ||
    order.items.length < 1 ||
    order.items.length > 50
  ) {
    throw new Error('Invalid store order.');
  }

  const items = order.items.map(item => {
    if (
      !item ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      item.name.trim().length > 150 ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 20
    ) {
      throw new Error('Invalid store order item.');
    }

    return {
      ...item,
      name: item.name.trim(),
      price: Number(item.price)
    };
  });

  for (const item of items) {
    if (!Number.isFinite(item.price) || item.price < 0 || item.price > 100000) {
      throw new Error('Invalid store item price.');
    }
  }

  const itemSubtotalCents = items.reduce(
    (sum, item) => sum + moneyToCents(item.price, 'item price') * item.quantity,
    0
  );
  if (!Number.isSafeInteger(itemSubtotalCents)) {
    throw new Error('Store order subtotal is too large.');
  }

  const subtotalCents = order.subtotal == null
    ? itemSubtotalCents
    : moneyToCents(order.subtotal, 'subtotal');
  const discountCents = order.discount == null
    ? 0
    : moneyToCents(order.discount, 'discount');
  const totalCents = moneyToCents(order.total, 'total');

  if (
    subtotalCents !== itemSubtotalCents ||
    discountCents > subtotalCents ||
    totalCents !== subtotalCents - discountCents
  ) {
    throw new Error('Order subtotal, discount, items, and total do not match.');
  }

  return {
    ...order,
    items,
    subtotalCents,
    discountCents,
    totalCents,
    couponCode: typeof order.couponCode === 'string'
      ? order.couponCode.slice(0, 40)
      : null
  };
}

export function saveStoreOrder(rawOrder) {
  const order = normalizeOrder(rawOrder);
  const existing = db.prepare(`
    SELECT * FROM store_orders WHERE order_number = ?
  `).get(order.orderNumber);

  const itemsJson = JSON.stringify(order.items);

  if (existing) {
    const legacySubtotalMatches =
      existing.subtotal_cents == null ||
      existing.subtotal_cents === order.subtotalCents;
    const same =
      existing.guild_id === order.guildId &&
      existing.customer_id === order.discordId &&
      existing.payment_method === order.paymentMethod &&
      existing.total_cents === order.totalCents &&
      existing.items_json === itemsJson &&
      legacySubtotalMatches &&
      (existing.discount_cents ?? 0) === order.discountCents;

    if (!same) {
      throw new Error('Order number already exists with different data.');
    }

    if (existing.subtotal_cents == null) {
      db.prepare(`
        UPDATE store_orders
        SET subtotal_cents = ?, discount_cents = ?, coupon_code = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE order_number = ?
      `).run(
        order.subtotalCents,
        order.discountCents,
        order.couponCode,
        order.orderNumber
      );
    }

    return getStoreOrder(order.orderNumber);
  }

  db.prepare(`
    INSERT INTO store_orders (
      order_number, guild_id, customer_id, payment_method,
      subtotal_cents, discount_cents, total_cents, coupon_code,
      items_json, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'received')
  `).run(
    order.orderNumber,
    order.guildId,
    order.discordId,
    order.paymentMethod,
    order.subtotalCents,
    order.discountCents,
    order.totalCents,
    order.couponCode,
    itemsJson
  );

  return getStoreOrder(order.orderNumber);
}

export function getStoreOrder(orderNumber) {
  const order = db.prepare(`
    SELECT * FROM store_orders WHERE order_number = ?
  `).get(orderNumber);

  if (!order) return null;

  return { ...order, items: JSON.parse(order.items_json) };
}

export function updateStoreOrderChannel(orderNumber, channelId) {
  db.prepare(`
    UPDATE store_orders
    SET channel_id = ?, status = 'ticket_created',
        updated_at = CURRENT_TIMESTAMP
    WHERE order_number = ?
  `).run(channelId, orderNumber);
}

export function updateStoreOrderStatus(orderNumber, guildId, status) {
  const allowed = ['pending', 'processing', 'completed', 'rejected'];
  if (!allowed.includes(status)) throw new Error('Invalid store order status.');

  const result = db.prepare(`
    UPDATE store_orders
    SET status = ?, updated_at = CURRENT_TIMESTAMP
    WHERE order_number = ? AND guild_id = ?
  `).run(status, orderNumber, guildId);

  return result.changes > 0;
}

export function createInvoiceForOrder(orderNumber, guildId, createdBy) {
  const existing = getInvoiceByOrderNumber(orderNumber, guildId);
  if (existing) return existing;

  const order = getStoreOrder(orderNumber);
  if (!order || order.guild_id !== guildId) {
    throw new Error('Store order was not found.');
  }

  const items = order.items.map(item => ({
    name: item.name,
    quantity: item.quantity,
    unitPriceCents: moneyToCents(item.price, 'item price')
  }));

  const itemSubtotalCents = items.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceCents,
    0
  );
  const subtotalCents = order.subtotal_cents ?? itemSubtotalCents;
  const discountCents = order.discount_cents ?? 0;
  const expectedTotalCents = order.total_cents;

  if (
    itemSubtotalCents !== subtotalCents ||
    discountCents < 0 ||
    discountCents > subtotalCents ||
    subtotalCents - discountCents !== expectedTotalCents
  ) {
    throw new Error('Saved order amounts do not match the invoice items.');
  }

  try {
    const invoiceId = createInvoice({
      guildId,
      customerId: order.customer_id,
      createdBy,
      items,
      discountCents,
      paymentMethod: order.payment_method,
      orderNumber,
      notes: `Store order: ${orderNumber}`
    });

    return getInvoice(invoiceId, guildId);
  } catch (error) {
    const invoice = getInvoiceByOrderNumber(orderNumber, guildId);
    if (invoice) return invoice;
    throw error;
  }
}

export function getInvoiceDelivery(invoiceId) {
  db.prepare(`
    INSERT OR IGNORE INTO invoice_delivery (invoice_id) VALUES (?)
  `).run(invoiceId);

  return db.prepare(`
    SELECT * FROM invoice_delivery WHERE invoice_id = ?
  `).get(invoiceId);
}

// status may be pending, sending, sent, or failed.
// "sending" is deliberately persisted before network delivery so an uncertain
// result is never automatically resent and duplicated.
export function markInvoiceDelivery(invoiceId, destination, status, error = null) {
  if (!['customer_dm', 'ticket'].includes(destination)) {
    throw new Error('Invalid invoice delivery destination.');
  }

  const normalizedStatus = typeof status === 'boolean'
    ? (status ? 'sent' : 'failed')
    : status;

  if (!['pending', 'sending', 'sent', 'failed'].includes(normalizedStatus)) {
    throw new Error('Invalid invoice delivery status.');
  }

  const attemptedColumn = destination === 'customer_dm'
    ? 'customer_dm_attempted_at'
    : 'ticket_attempted_at';
  const statusColumn = destination === 'customer_dm'
    ? 'customer_dm_status'
    : 'ticket_status';

  db.prepare(`
    INSERT OR IGNORE INTO invoice_delivery (invoice_id) VALUES (?)
  `).run(invoiceId);

  db.prepare(`
    UPDATE invoice_delivery
    SET ${statusColumn} = ?,
        ${attemptedColumn} = CASE
          WHEN ? = 'sending' THEN CURRENT_TIMESTAMP
          ELSE ${attemptedColumn}
        END,
        last_error = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE invoice_id = ?
  `).run(
    normalizedStatus,
    normalizedStatus,
    error ? String(error).slice(0, 1000) : null,
    invoiceId
  );

  return getInvoiceDelivery(invoiceId);
}

export function updateInvoiceStatus(invoiceId, guildId, status) {
  if (!['paid', 'unpaid', 'cancelled'].includes(status)) {
    throw new Error('Invalid invoice status.');
  }

  const result = db.prepare(`
    UPDATE invoices
    SET status = ?,
        paid_at = CASE WHEN ? = 'paid' THEN CURRENT_TIMESTAMP ELSE NULL END
    WHERE id = ? AND guild_id = ?
  `).run(status, status, invoiceId, guildId);

  return result.changes > 0;
}

export function getInvoices(guildId, limit = 20) {
  const safeLimit = Number.isSafeInteger(limit)
    ? Math.min(100, Math.max(1, limit))
    : 20;

  return db.prepare(`
    SELECT * FROM invoices
    WHERE guild_id = ?
    ORDER BY id DESC
    LIMIT ?
  `).all(guildId, safeLimit);
}
