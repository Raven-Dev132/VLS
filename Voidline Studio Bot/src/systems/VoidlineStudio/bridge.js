import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} from 'discord.js';

import { config } from '../../config.js';
import {
  saveStoreOrder,
  updateStoreOrderChannel
} from '../invoices/invoiceManager.js';

let discordClient = null;
let server = null;
const orderTicketLocks = new Map();

function authorized(req) {
  const expected = config.VoidlineStudio.bridgeSecret;
  const received = req.headers['x-voidlinestudio-secret'];

  if (
    typeof expected !== 'string' ||
    expected.length < 32 ||
    typeof received !== 'string'
  ) return false;

  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function readBody(req) {
  const chunks = [];
  let totalBytes = 0;
  const maxBytes = 64 * 1024;

  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > maxBytes) {
      const error = new Error('Request body too large');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(buffer);
  }

  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('JSON body must be an object');
    }
    return parsed;
  } catch (error) {
    error.statusCode = 400;
    throw error;
  }
}

function isAdminMember(member) {
  return Boolean(
    config.VoidlineStudio.adminIds.includes(member.id) ||
    member.permissions?.has(PermissionFlagsBits.Administrator) ||
    member.roles?.cache?.has(config.VoidlineStudio.adminRoleId)
  );
}
function hasSecurityAccess(member) {
  return Boolean(
    member.id === config.VoidlineStudio.securityOwnerId ||
    member.roles?.cache?.has(config.VoidlineStudio.securityRoleId)
  );
}


const reviewPublishLocks = new Map();

async function publishProductReview(rawReview) {
  const reviewId = Number(rawReview?.reviewId);
  const discordId = rawReview?.discordId;
  const username = rawReview?.username;
  const productName = rawReview?.productName;
  const rating = Number(rawReview?.rating);
  const title = rawReview?.title;
  const body = rawReview?.body;
  const createdAt = rawReview?.createdAt;

  if (
    !Number.isSafeInteger(reviewId) || reviewId < 1 ||
    typeof discordId !== "string" || !/^\d{17,20}$/.test(discordId) ||
    typeof username !== "string" || !username.trim() || username.length > 256 ||
    typeof productName !== "string" || !productName.trim() || productName.length > 256 ||
    !Number.isInteger(rating) || rating < 1 || rating > 5 ||
    typeof title !== "string" || !title.trim() || title.length > 256 ||
    typeof body !== "string" || !body.trim() || body.length > 3500
  ) {
    const error = new Error("Invalid product review data.");
    error.statusCode = 400;
    throw error;
  }

  if (reviewPublishLocks.has(reviewId)) {
    return reviewPublishLocks.get(reviewId);
  }

  const task = (async () => {
    const channelId = config.channels?.reviews;

    if (!channelId) {
      const error = new Error("Reviews channel is not configured.");
      error.statusCode = 500;
      throw error;
    }

    const guild = await discordClient.guilds.fetch(config.VoidlineStudio.guildId);
    const channel = await guild.channels.fetch(channelId);

    if (!channel?.isTextBased() || !channel.messages) {
      const error = new Error("Reviews channel was not found.");
      error.statusCode = 500;
      throw error;
    }

    const marker = "VoidlineStudio Review ID: " + reviewId;
    const recent = await channel.messages.fetch({ limit: 100 });

    const existing = recent.find(message =>
      message.author.id === discordClient.user.id &&
      message.embeds.some(embed => embed.footer?.text === marker)
    );

    if (existing) {
      return { messageId: existing.id, alreadyPublished: true };
    }

    const parsedDate = createdAt ? Date.parse(createdAt) : NaN;
    const safeDate = Number.isNaN(parsedDate) ? new Date() : new Date(parsedDate);

    const reviewer = await discordClient.users.fetch(discordId).catch(() => null);

    const avatarUrl = reviewer?.displayAvatarURL({
      extension: "png",
      size: 256
    });

    const reviewerName =
      reviewer?.globalName ||
      reviewer?.username ||
      username.trim();

    const embed = new EmbedBuilder()
      .setColor(config.color)
      .setAuthor({
        name: reviewerName,
        ...(avatarUrl ? { iconURL: avatarUrl } : {})
      })
      .setTitle("Customer Review")
      .setDescription(
        "\u2B50".repeat(rating) + "\u2606".repeat(5 - rating) +
        "\n\n**" + title.trim() + "**\n" + body.trim()
      )
      .addFields({
        name: "Product",
        value: productName.trim(),
        inline: true
      })
      .setFooter({ text: marker })
      .setTimestamp(safeDate);

    const message = await channel.send({
      content: "<@" + discordId + ">",
      embeds: [embed],
      allowedMentions: {
        parse: [],
        users: [discordId]
      }
    });

    return { messageId: message.id, alreadyPublished: false };
  })().finally(() => {
    reviewPublishLocks.delete(reviewId);
  });

  reviewPublishLocks.set(reviewId, task);
  return task;
}

const securityPublishLocks = new Map();

async function publishSecurityAlert(rawAlert) {
  const eventId = Number(rawAlert?.eventId);
  const eventType = rawAlert?.eventType;

  if (
    !Number.isSafeInteger(eventId) ||
    eventId < 1 ||
    typeof eventType !== "string" ||
    !/^[a-z0-9_]{1,60}$/i.test(eventType)
  ) {
    const error = new Error("Invalid security alert data.");
    error.statusCode = 400;
    throw error;
  }

  if (securityPublishLocks.has(eventId)) {
    return securityPublishLocks.get(eventId);
  }

  const task = (async () => {
    const channelId = config.VoidlineStudio.securityAlertChannelId;

    if (!channelId) {
      const error = new Error("Security alert channel is not configured.");
      error.statusCode = 500;
      throw error;
    }

    const guild = await discordClient.guilds.fetch(
      config.VoidlineStudio.guildId
    );

    const channel = await guild.channels.fetch(channelId);

    if (!channel?.isTextBased() || !channel.messages) {
      const error = new Error("Security alert channel was not found.");
      error.statusCode = 500;
      throw error;
    }

    const marker = "VoidlineStudio Security Event ID: " + eventId;
    const recent = await channel.messages.fetch({ limit: 100 });

    const existing = recent.find(message =>
      message.author.id === discordClient.user.id &&
      message.embeds.some(embed => embed.footer?.text === marker)
    );

    if (existing) {
      return {
        messageId: existing.id,
        alreadyPublished: true
      };
    }

    const embed = new EmbedBuilder()
      .setColor(config.color)
      .setTitle("Security Notice")
      .setDescription(
        "A security event has been reviewed by the authorized team. " +
        "This notice does not identify an account or disclose private information."
      )
      .addFields({
        name: "Event Category",
        value: eventType,
        inline: true
      })
      .setFooter({ text: marker })
      .setTimestamp();

    const message = await channel.send({
      embeds: [embed],
      allowedMentions: { parse: [] }
    });

    return {
      messageId: message.id,
      alreadyPublished: false
    };
  })().finally(() => {
    securityPublishLocks.delete(eventId);
  });

  securityPublishLocks.set(eventId, task);
  return task;
}
function buildOrderMessage(order, adminRole) {
  const productList = order.items.map(item =>
    `- ${item.name} x ${item.quantity} - $${(item.price * item.quantity).toFixed(2)}`
  ).join('\n');

  const embed = new EmbedBuilder()
    .setColor(config.color)
    .setTitle('VOIDLINE STUDIO')
    .setDescription(
      `Welcome <@${order.discordId}>!\n\n` +
      'Your store order has been received. Our team will review it.'
    )
    .addFields(
      { name: 'Order Number', value: order.orderNumber, inline: true },
      { name: 'Order Status', value: 'Pending', inline: true },
      { name: 'Products', value: productList.slice(0, 1024) || 'No products' },
      { name: 'Subtotal', value: `$${Number(order.subtotal).toFixed(2)} USD`, inline: true },
      { name: 'Discount', value: `$${Number(order.discount).toFixed(2)} USD`, inline: true },
      { name: 'Payment Method', value: order.paymentMethod, inline: true },
      { name: 'Total', value: `$${order.total.toFixed(2)} USD`, inline: true }
    )
    .setFooter({ text: 'Voidline Studio - Order Management' })
    .setTimestamp();

  const mainButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('VoidlineStudio_ticket_close')
      .setLabel('Close Ticket')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('VoidlineStudio_invoice_create')
      .setLabel('Create Invoice')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('VoidlineStudio_payment_unconfigured')
      .setLabel('Pay Now - Coming Soon')
      .setStyle(ButtonStyle.Success)
      .setDisabled(true)
  );

  const statusButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('VoidlineStudio_status_pending').setLabel('Pending').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('VoidlineStudio_status_processing').setLabel('Processing').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('VoidlineStudio_status_completed').setLabel('Completed').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('VoidlineStudio_status_rejected').setLabel('Rejected').setStyle(ButtonStyle.Danger)
  );

  return { embed, components: [mainButtons, statusButtons], adminRole };
}

async function ensureOrderMessage(channel, order, adminRole) {
  const recent = await channel.messages.fetch({ limit: 50 });
  const existing = recent.find(message =>
    message.author.id === discordClient.user.id &&
    message.embeds.some(embed =>
      embed.title === 'VOIDLINE STUDIO' &&
      embed.fields?.some(field =>
        field.name === 'Order Number' && field.value === order.orderNumber
      )
    )
  );

  if (existing) return existing;

  const payload = buildOrderMessage(order, adminRole);
  return channel.send({
    content: `<@${order.discordId}> <@&${adminRole.id}>`,
    embeds: [payload.embed],
    components: payload.components,
    allowedMentions: {
      users: [order.discordId],
      roles: [adminRole.id]
    }
  });
}

async function createOrderTicketInternal(rawOrder) {
  const guildId = config.VoidlineStudio.guildId;
  const categoryId = config.VoidlineStudio.ticketCategoryId;
  const adminRoleId = config.VoidlineStudio.adminRoleId;

  if (!guildId || !categoryId || !adminRoleId) {
    throw new Error('Store Discord configuration is incomplete.');
  }
  if (!discordClient?.isReady()) throw new Error('Discord bot is not ready.');

  const order = {
    ...rawOrder,
    subtotal: rawOrder.subtotal == null
      ? rawOrder.items?.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0)
      : Number(rawOrder.subtotal),
    discount: rawOrder.discount == null ? 0 : Number(rawOrder.discount),
    total: Number(rawOrder.total)
  };

  if (
    typeof order.orderNumber !== 'string' ||
    !/^RVN-[A-F0-9]{10}$/.test(order.orderNumber) ||
    typeof order.discordId !== 'string' ||
    !/^\d{17,20}$/.test(order.discordId) ||
    !Array.isArray(order.items) ||
    order.items.length < 1 ||
    order.items.length > 50 ||
    order.items.some(item =>
      !item ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      item.name.trim().length > 150 ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 20 ||
      !Number.isFinite(Number(item.price)) ||
      Number(item.price) < 0 ||
      Number(item.price) > 100000
    ) ||
    !['Visa', 'PayPal', 'Apple Pay', 'Google Pay'].includes(order.paymentMethod) ||
    !Number.isFinite(order.subtotal) ||
    !Number.isFinite(order.discount) ||
    !Number.isFinite(order.total) ||
    order.subtotal < 0 ||
    order.discount < 0 ||
    order.discount > order.subtotal ||
    order.total < 0 ||
    Math.round(order.subtotal * 100) !== Math.round(
      order.items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0) * 100
    ) ||
    Math.round(order.subtotal * 100) - Math.round(order.discount * 100) !== Math.round(order.total * 100)
  ) {
    throw new Error('Invalid order data or inconsistent totals.');
  }

  // Save validated order with subtotal and discount before Discord side effects.
  saveStoreOrder({ ...order, guildId });

  const guild = await discordClient.guilds.fetch(guildId);
  const category = await guild.channels.fetch(categoryId);
  const adminRole = await guild.roles.fetch(adminRoleId);

  if (!category || category.type !== ChannelType.GuildCategory) {
    throw new Error('Ticket category was not found.');
  }
  if (!adminRole) throw new Error('Configured admin role was not found.');

  await guild.members.fetch(order.discordId);

  const expectedTopic = `order:${order.orderNumber}|owner:${order.discordId}`;
  await guild.channels.fetch();

  let channel = guild.channels.cache.find(item =>
    item.type === ChannelType.GuildText && item.topic === expectedTopic
  );

  if (channel && channel.parentId !== category.id) {
    throw new Error('Existing order ticket is outside the configured category.');
  }

  if (!channel) {
    channel = await guild.channels.create({
      name: `ticket-${order.orderNumber.toLowerCase()}`,
      type: ChannelType.GuildText,
      parent: category.id,
      topic: expectedTopic,
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: order.discordId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles
          ]
        },
        {
          id: adminRole.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.ManageMessages
          ]
        },
        {
          id: discordClient.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.AttachFiles
          ]
        }
      ]
    });
  }

  // Both first creation and retries repair a missing initial order message.
  await ensureOrderMessage(channel, order, adminRole);
  updateStoreOrderChannel(order.orderNumber, channel.id);
  return channel;
}

async function createOrderTicket(rawOrder) {
  const orderNumber = rawOrder?.orderNumber;

  if (
    typeof orderNumber !== 'string' ||
    !/^RVN-[A-F0-9]{10}$/.test(orderNumber)
  ) {
    throw new Error('Invalid order number.');
  }

  const existingTask = orderTicketLocks.get(orderNumber);

  if (existingTask) {
    return existingTask;
  }

  const task = createOrderTicketInternal(rawOrder)
    .finally(() => {
      orderTicketLocks.delete(orderNumber);
    });

  orderTicketLocks.set(orderNumber, task);

  return task;
}

export function startVoidlineStudioBridge(client) {
  discordClient = client;
  const port = config.VoidlineStudio.bridgePort;

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid Voidline Studio bridge port.');
  }
  if (server) return;

  server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    const send = (status, body) => {
      if (res.headersSent) return;
      res.writeHead(status);
      res.end(JSON.stringify(body));
    };

    if (req.method === 'GET' && req.url === '/health') {
      if (!authorized(req)) return send(401, { success: false, message: 'Unauthorized' });
      return send(200, { success: true, botReady: Boolean(discordClient?.isReady()) });
    }

    if (
      req.method !== 'POST' ||
      ![
        '/auth/check-admin',
        '/auth/check-security-access',
        '/security/publish-alert',
        '/orders/create-ticket',
        '/reviews/publish'
      ].includes(req.url)
    ) {
      return send(404, { success: false, message: 'Not found' });
    }

    if (!authorized(req)) return send(401, { success: false, message: 'Unauthorized' });
    if (!discordClient?.isReady()) return send(503, { success: false, message: 'Bot not ready' });

    try {
      const body = await readBody(req);

      if (req.url === '/auth/check-admin') {
        const discordId = body.discordId;
        if (typeof discordId !== 'string' || !/^\d{17,20}$/.test(discordId)) {
          return send(400, { success: false, message: 'Invalid Discord user ID' });
        }

        const guild = await discordClient.guilds.fetch(config.VoidlineStudio.guildId);
        let member;
        try {
          member = await guild.members.fetch({ user: discordId, force: true });
        } catch (error) {
          if (error?.code === 10007 || error?.status === 404) {
            return send(200, { success: true, isAdmin: false });
          }
          throw error;
        }

        return send(200, { success: true, isAdmin: isAdminMember(member) });
      }

      if (req.url === '/auth/check-security-access') {
        const discordId = body.discordId;

        if (
          typeof discordId !== 'string' ||
          !/^\d{17,20}$/.test(discordId)
        ) {
          return send(400, {
            success: false,
            message: 'Invalid Discord user ID'
          });
        }

        const guild = await discordClient.guilds.fetch(
          config.VoidlineStudio.guildId
        );

        let member;

        try {
          member = await guild.members.fetch({
            user: discordId,
            force: true
          });
        } catch (error) {
          if (error?.code === 10007 || error?.status === 404) {
            return send(200, {
              success: true,
              hasAccess: false
            });
          }
          throw error;
        }

        return send(200, {
          success: true,
          hasAccess: hasSecurityAccess(member)
        });
      }

      if (req.url === '/security/publish-alert') {
        const result = await publishSecurityAlert(body);

        return send(200, {
          success: true,
          messageId: result.messageId,
          alreadyPublished: result.alreadyPublished
        });
      }
      if (req.url === '/reviews/publish') {
        const result = await publishProductReview(body);
        return send(200, {
          success: true,
          messageId: result.messageId,
          alreadyPublished: result.alreadyPublished
        });
      }

      const ticket = await createOrderTicket(body);
      return send(200, { success: true, ticketChannelId: ticket.id });
    } catch (error) {
      console.error('[Voidline Bridge] Request failed:', error);
      const status = error.statusCode || 400;
      return send(status, {
        success: false,
        message: status >= 500
          ? 'Bridge operation failed. Check bot logs.'
          : error.message || 'Invalid request.'
      });
    }
  });

  server.on('error', error => {
    console.error('[Voidline Bridge] Server error:', error);
    server = null;
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[Voidline Bridge] Listening on 127.0.0.1:${port}`);
  });
}
