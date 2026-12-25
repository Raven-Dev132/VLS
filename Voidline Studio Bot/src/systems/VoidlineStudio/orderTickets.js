
import {
  AttachmentBuilder,
  EmbedBuilder,
  PermissionFlagsBits
} from 'discord.js';

import { config } from '../../config.js';

import {
  createInvoiceForOrder,
  getInvoiceDelivery,
  markInvoiceDelivery,
  updateStoreOrderStatus
} from '../invoices/invoiceManager.js';

import { createInvoicePDF } from '../invoices/invoicePDF.js';

const closingChannels = new Set();

const STATUS_OPTIONS = {
  VoidlineStudio_status_pending: {
    label: '🟡 Pending',
    dbStatus: 'pending',
    color: 0xF1C40F
  },
  VoidlineStudio_status_processing: {
    label: '🔵 Processing',
    dbStatus: 'processing',
    color: 0x3498DB
  },
  VoidlineStudio_status_completed: {
    label: '🟢 Completed',
    dbStatus: 'completed',
    color: 0x2ECC71
  },
  VoidlineStudio_status_rejected: {
    label: '🔴 Rejected',
    dbStatus: 'rejected',
    color: 0xE74C3C
  }
};

function getTicketOwner(channel) {
  const match = channel.topic?.match(/owner:(\d{17,20})/);
  return match?.[1] || null;
}

function isOrderTicket(channel) {
  return (
    channel?.topic?.includes('order:') &&
    channel.topic.includes('owner:') &&
    (!config.channels.ticketsCategory ||
      channel.parentId === config.channels.ticketsCategory)
  );
}

function isAdmin(interaction) {
  const member = interaction.member;
  const userId = interaction.user.id;

  if (config.VoidlineStudio.adminIds.includes(userId)) {
    return true;
  }

  if (member?.permissions?.has?.(PermissionFlagsBits.Administrator)) {
    return true;
  }

  return Boolean(
    config.roles.VoidlineStudioAdmin &&
    member?.roles?.cache?.has(config.roles.VoidlineStudioAdmin)
  );
}

async function deny(interaction) {
  return interaction.reply({
    content: 'You do not have permission to do this.',
    ephemeral: true
  });
}

function formatMessage(message) {
  const timestamp = new Date(message.createdTimestamp).toISOString();
  const author = `${message.author.tag} (${message.author.id})`;

  const lines = [
    '--------------------------------------------------',
    `Date: ${timestamp}`,
    `Author: ${author}`,
    `Message ID: ${message.id}`,
    '',
    message.content || '[No text content]'
  ];

  if (message.attachments.size > 0) {
    lines.push('', 'Attachments:');

    for (const attachment of message.attachments.values()) {
      lines.push(`${attachment.name || 'File'}: ${attachment.url}`);
    }
  }

  if (message.embeds.length > 0) {
    lines.push('', 'Embeds:');

    for (const embed of message.embeds) {
      if (embed.title) lines.push(`Title: ${embed.title}`);
      if (embed.description) {
        lines.push(`Description: ${embed.description}`);
      }

      for (const field of embed.fields || []) {
        lines.push(`${field.name}: ${field.value}`);
      }
    }
  }

  return lines.join('\n');
}

async function createOrderTranscript(channel) {
  const messages = [];
  let before;

  while (true) {
    const options = { limit: 100 };

    if (before) {
      options.before = before;
    }

    const page = await channel.messages.fetch(options);

    if (page.size === 0) break;

    messages.push(...page.values());

    const oldestMessage = page.last();

    if (!oldestMessage || page.size < 100) break;

    before = oldestMessage.id;
  }

  messages.sort(
    (a, b) => a.createdTimestamp - b.createdTimestamp
  );

  const orderNumber =
    channel.topic?.match(/order:([^|]+)/)?.[1] || channel.name;

  const lines = [
    'VOIDLINE STUDIO - STORE ORDER TRANSCRIPT',
    '==========================================',
    `Order: ${orderNumber}`,
    `Channel: ${channel.name}`,
    `Channel ID: ${channel.id}`,
    `Owner ID: ${getTicketOwner(channel) || 'Unknown'}`,
    `Created: ${channel.createdAt?.toISOString() || 'Unknown'}`,
    `Exported: ${new Date().toISOString()}`,
    `Total Messages: ${messages.length}`,
    '',
    ...messages.map(formatMessage),
    '',
    '============= END OF TRANSCRIPT ============='
  ];

  const maxBytes = 7 * 1024 * 1024;
  const chunks = [];
  let current = '';

  for (const line of lines) {
    const candidate = current
      ? `${current}\n${line}`
      : line;

    if (
      Buffer.byteLength(candidate, 'utf8') > maxBytes &&
      current
    ) {
      chunks.push(current);
      current = line;
    } else {
      current = candidate;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return {
    orderNumber,
    messagesCount: messages.length,
    chunks
  };
}

async function archiveAndDeleteTicket(interaction, channel) {
  const logsChannel = await interaction.client.channels.fetch(
    config.channels.logs
  );

  if (
    !logsChannel ||
    typeof logsChannel.send !== 'function'
  ) {
    throw new Error('Transcript logs channel is unavailable.');
  }

  const transcript = await createOrderTranscript(channel);

  const safeOrderNumber = transcript.orderNumber.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );

  for (let i = 0; i < transcript.chunks.length; i++) {
    const file = new AttachmentBuilder(
      Buffer.from(transcript.chunks[i], 'utf8'),
      {
        name: `transcript-${safeOrderNumber}-${i + 1}.txt`
      }
    );

    const embed = i === 0
      ? new EmbedBuilder()
          .setColor(0xB0122B)
          .setTitle('Store Order Transcript')
          .addFields(
            {
              name: 'Order',
              value: transcript.orderNumber,
              inline: true
            },
            {
              name: 'Channel',
              value: channel.name,
              inline: true
            },
            {
              name: 'Messages',
              value: String(transcript.messagesCount),
              inline: true
            },
            {
              name: 'Owner',
              value: getTicketOwner(channel) || 'Unknown',
              inline: true
            }
          )
          .setTimestamp()
      : undefined;

    await logsChannel.send({
      content:
        `Store ticket transcript: ${transcript.orderNumber} ` +
        `(Part ${i + 1}/${transcript.chunks.length})`,
      embeds: embed ? [embed] : [],
      files: [file]
    });
  }

  await channel.delete(
    `Store order ${transcript.orderNumber} archived successfully`
  );

  return transcript;
}

export async function handleOrderTicketButton(interaction) {
  if (!interaction.isButton()) return false;

  const customId = interaction.customId;

  const knownButton =
  customId === 'VoidlineStudio_ticket_close' ||
  customId === 'VoidlineStudio_invoice_create' ||
  Object.hasOwn(STATUS_OPTIONS, customId);

  if (!knownButton) return false;
  const channel = interaction.channel;

  if (!isOrderTicket(channel)) {
    await interaction.reply({
      content: 'This is not a valid store order ticket.',
      ephemeral: true
    });

    return true;
  }

  const ownerId = getTicketOwner(channel);
  const admin = isAdmin(interaction);
  const isOwner = interaction.user.id === ownerId;

  if (customId === 'VoidlineStudio_invoice_create') {
    await handleCreateOrderInvoice(interaction, channel, ownerId);
    return true;
  }

  if (!ownerId) {
    await interaction.reply({
      content: 'Could not identify the ticket owner.',
      ephemeral: true
    });

    return true;
  }

  if (Object.hasOwn(STATUS_OPTIONS, customId)) {
    if (!admin) {
      await deny(interaction);
      return true;
    }

    const status = STATUS_OPTIONS[customId];
    const originalEmbed = interaction.message.embeds[0];

    if (!originalEmbed) {
      await interaction.reply({
        content: 'The order embed could not be found.',
        ephemeral: true
      });

      return true;
    }

    const embed = EmbedBuilder.from(originalEmbed);
    const fields = [...(originalEmbed.fields || [])];

    const statusIndex = fields.findIndex(field =>
      field.name.toLowerCase().includes('status') ||
      field.name.includes('حالة الطلب')
    );

    if (statusIndex >= 0) {
      fields[statusIndex] = {
        ...fields[statusIndex],
        value: status.label
      };
    } else {
      fields.push({
        name: 'Status',
        value: status.label,
        inline: true
      });
    }

    embed.setColor(status.color).setFields(fields);

    const orderNumber = channel.topic?.match(/order:([^|]+)/)?.[1];
    if (!orderNumber || !updateStoreOrderStatus(orderNumber, interaction.guildId, status.dbStatus)) {
      await interaction.reply({
        content: 'Could not update the order status in the database.',
        ephemeral: true
      });
      return true;
    }

    await interaction.update({
      embeds: [embed]
    });

    return true;
  }

  if (customId === 'VoidlineStudio_ticket_close') {
    if (!admin && !isOwner) {
      await deny(interaction);
      return true;
    }

    if (closingChannels.has(channel.id)) {
      await interaction.reply({
        content: 'This ticket is already being archived.',
        ephemeral: true
      });

      return true;
    }

    closingChannels.add(channel.id);

    try {
      await interaction.deferReply({ ephemeral: true });

      const transcript = await archiveAndDeleteTicket(
        interaction,
        channel
      );

      await interaction.editReply({
        content:
          `Ticket archived successfully. ` +
          `${transcript.messagesCount} messages saved to the logs channel.`
      });
    } catch (error) {
      console.error('[ORDER TICKET] Archive failed:', error);

      if (interaction.deferred || interaction.replied) {
        await interaction.editReply({
          content:
            'Could not save the transcript or delete the ticket. ' +
            'The channel has been kept to protect the conversation.'
        }).catch(() => {});
      }
    } finally {
      closingChannels.delete(channel.id);
    }

    return true;
  }

  return true;
}


async function handleCreateOrderInvoice(interaction, channel, ownerId) {
  if (!isAdmin(interaction)) {
    await deny(interaction);
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  try {
    const orderNumber =
      channel.topic?.match(/order:([^|]+)/)?.[1];

    if (!orderNumber) {
      throw new Error('Order number was not found in ticket topic.');
    }

    const invoice = createInvoiceForOrder(
      orderNumber,
      interaction.guildId,
      interaction.user.id
    );

    const delivery = getInvoiceDelivery(invoice.id);

    const customer = await interaction.client.users.fetch(ownerId);

    const pdf = await createInvoicePDF(
      invoice,
      interaction.guild.name
    );

    const fileName = `${invoice.invoice_number}.pdf`;

    let dmResult = delivery.customer_dm_status;
    let ticketResult = delivery.ticket_status;

    if (dmResult === 'pending' || dmResult === 'failed') {
      // Persist "sending" first. If Discord accepted the message but the
      // response/DB write is lost, a later click will not blindly duplicate it.
      markInvoiceDelivery(invoice.id, 'customer_dm', 'sending');
      try {
        await customer.send({
          content: `Invoice ${invoice.invoice_number} for order ${orderNumber}.`,
          files: [new AttachmentBuilder(pdf, { name: fileName })]
        });
      } catch (error) {
        markInvoiceDelivery(invoice.id, 'customer_dm', 'failed', error.message);
        dmResult = 'failed';
      }
      if (dmResult !== 'failed') {
        markInvoiceDelivery(invoice.id, 'customer_dm', 'sent');
        dmResult = 'sent';
      }
    } else if (dmResult === 'sending') {
      dmResult = 'sending - verify manually before retry';
    }

    if (ticketResult === 'pending' || ticketResult === 'failed') {
      markInvoiceDelivery(invoice.id, 'ticket', 'sending');
      try {
        await channel.send({
          content: `Invoice ${invoice.invoice_number} — Order ${orderNumber}`,
          files: [new AttachmentBuilder(pdf, { name: fileName })]
        });
      } catch (error) {
        markInvoiceDelivery(invoice.id, 'ticket', 'failed', error.message);
        ticketResult = 'failed';
      }
      if (ticketResult !== 'failed') {
        markInvoiceDelivery(invoice.id, 'ticket', 'sent');
        ticketResult = 'sent';
      }
    } else if (ticketResult === 'sending') {
      ticketResult = 'sending - verify manually before retry';
    }

    const latest = getInvoiceDelivery(invoice.id);

    await interaction.editReply({
      content:
        `Invoice: ${invoice.invoice_number}\n` +
        `Order: ${orderNumber}\n` +
        `Payment method: ${invoice.payment_method}\n` +
        `Customer DM: ${latest.customer_dm_status}\n` +
        `Ticket PDF: ${latest.ticket_status}\n\n` +
        (
          latest.customer_dm_status === 'sent' &&
          latest.ticket_status === 'sent'
            ? 'Invoice delivery completed.'
            : 'Delivery is incomplete. Failed steps may be retried. Any step marked sending must be checked manually before retrying to avoid duplicate delivery.'
        )
    });
  } catch (error) {
    console.error('[ORDER INVOICE] Failed:', error);

    await interaction.editReply({
      content: `Could not create or deliver the invoice: ${error.message}`
    });
  }
}
