import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
  AttachmentBuilder,
  PermissionFlagsBits
} from 'discord.js';

import {
  createInvoice,
  getInvoice,
  getInvoiceDelivery,
  markInvoiceDelivery
} from './invoiceManager.js';

import { createInvoicePDF } from './invoicePDF.js';
import { makeEmbed, logToGuild } from '../../utils.js';
import { config } from '../../config.js';

function isVoidlineAdmin(interaction) {
  return Boolean(
    config.VoidlineStudio.adminIds.includes(interaction.user.id) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
    interaction.member?.roles?.cache?.has(config.VoidlineStudio.adminRoleId)
  );
}

export function createInvoicePanel() {
  const embed = makeEmbed(
    'نظام الفواتير',
    'اضغط على الزر أدناه لإنشاء فاتورة جديدة. جميع الفواتير بالدولار الأمريكي (USD).'
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('invoice:create')
      .setLabel('إنشاء فاتورة')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row] };
}

export async function handleInvoiceButton(interaction) {
  if (interaction.customId !== 'invoice:create') return false;

  if (!isVoidlineAdmin(interaction)) {
    await interaction.reply({
      content: 'ليس لديك صلاحية إنشاء الفواتير.',
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const modal = new ModalBuilder()
    .setCustomId('invoice:create:modal')
    .setTitle('إنشاء فاتورة جديدة');

  const customer = new TextInputBuilder()
    .setCustomId('customer')
    .setLabel('معرّف العميل في Discord')
    .setPlaceholder('مثال: 123456789012345678')
    .setStyle(TextInputStyle.Short)
    .setRequired(true);

  const product = new TextInputBuilder()
    .setCustomId('product')
    .setLabel('اسم المنتج أو الخدمة')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(100);

  const quantity = new TextInputBuilder()
    .setCustomId('quantity')
    .setLabel('الكمية')
    .setPlaceholder('1')
    .setStyle(TextInputStyle.Short)
    .setValue('1')
    .setRequired(true);

  const price = new TextInputBuilder()
    .setCustomId('price')
    .setLabel('سعر الوحدة بالدولار')
    .setPlaceholder('10.00')
    .setStyle(TextInputStyle.Short)
    .setRequired(true);

  const notes = new TextInputBuilder()
    .setCustomId('notes')
    .setLabel('ملاحظات (اختياري)')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(false)
    .setMaxLength(500);

  modal.addComponents(
    new ActionRowBuilder().addComponents(customer),
    new ActionRowBuilder().addComponents(product),
    new ActionRowBuilder().addComponents(quantity),
    new ActionRowBuilder().addComponents(price),
    new ActionRowBuilder().addComponents(notes)
  );

  await interaction.showModal(modal);
  return true;
}

export async function handleInvoiceModal(interaction) {
  if (interaction.customId !== 'invoice:create:modal') return false;

  if (!isVoidlineAdmin(interaction)) {
    await interaction.reply({
      content: 'ليس لديك صلاحية إنشاء الفواتير.',
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const customerId = interaction.fields.getTextInputValue('customer').trim();
  const product = interaction.fields.getTextInputValue('product').trim();
  const quantityText = interaction.fields.getTextInputValue('quantity').trim();
  const priceText = interaction.fields.getTextInputValue('price').trim();
  const notes = interaction.fields.getTextInputValue('notes').trim();

  if (!/^\d{17,20}$/.test(customerId)) {
    await interaction.reply({
      content: 'معرّف العميل غير صحيح.',
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const quantity = Number(quantityText);
  const price = Number(priceText);

  if (
    !product ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > 100000 ||
    !Number.isFinite(price) ||
    price <= 0 ||
    price > Number.MAX_SAFE_INTEGER / 100
  ) {
    await interaction.reply({
      content: 'الكمية أو السعر غير صحيح.',
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const unitPriceCents = Math.round(price * 100);
  if (!Number.isSafeInteger(unitPriceCents)) {
    await interaction.reply({
      content: 'قيمة السعر أكبر من الحد المسموح.',
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const customer = await interaction.client.users.fetch(customerId);
    if (customer.bot) {
      return interaction.editReply({
        content: 'لا يمكن إصدار فاتورة لحساب بوت.'
      });
    }

    const invoiceId = createInvoice({
      guildId: interaction.guildId,
      customerId,
      createdBy: interaction.user.id,
      items: [{ name: product, quantity, unitPriceCents }],
      notes
    });

    const invoice = getInvoice(invoiceId, interaction.guildId);
    const pdf = await createInvoicePDF(invoice, interaction.guild.name);
    const fileName = `${invoice.invoice_number}.pdf`;
    const delivery = getInvoiceDelivery(invoice.id);
    let dmStatus = delivery.customer_dm_status;

    if (dmStatus === 'pending' || dmStatus === 'failed') {
      markInvoiceDelivery(invoice.id, 'customer_dm', 'sending');

      try {
        await customer.send({
          embeds: [
            makeEmbed(
              'فاتورة جديدة من Voidline Studio',
              `مرحبًا ${customer}، تم إصدار فاتورة جديدة لك.\n\n` +
              `**رقم الفاتورة:** ${invoice.invoice_number}\n` +
              `**الإجمالي:** $${(invoice.total_cents / 100).toFixed(2)}\n` +
              '**الحالة:** غير مدفوعة'
            )
          ],
          files: [new AttachmentBuilder(pdf, { name: fileName })]
        });
      } catch (error) {
        markInvoiceDelivery(invoice.id, 'customer_dm', 'failed', error.message);
        dmStatus = 'failed';
      }

      if (dmStatus !== 'failed') {
        markInvoiceDelivery(invoice.id, 'customer_dm', 'sent');
        dmStatus = 'sent';
      }
    } else if (dmStatus === 'sending') {
      dmStatus = 'sending - verify manually before retry';
    }

    await logToGuild(
      interaction.guild,
      'فاتورة جديدة',
      `**رقم الفاتورة:** ${invoice.invoice_number}\n` +
      `**العميل:** ${customer}\n` +
      `**أنشأها:** ${interaction.user}\n` +
      `**الإجمالي:** $${(invoice.total_cents / 100).toFixed(2)}\n` +
      '**الحالة:** غير مدفوعة',
      new AttachmentBuilder(pdf, { name: fileName })
    );

    await interaction.editReply({
      content:
        `تم إنشاء الفاتورة.\n\n` +
        `**رقم الفاتورة:** ${invoice.invoice_number}\n` +
        `**العميل:** ${customer}\n` +
        `**الإجمالي:** $${(invoice.total_cents / 100).toFixed(2)}\n` +
        `**حالة إرسال الخاص:** ${dmStatus}`
    });
  } catch (error) {
    console.error('Invoice modal error:', error);
    await interaction.editReply({
      content: 'حدث خطأ أثناء إنشاء الفاتورة. راجع سجل تشغيل البوت.'
    });
  }

  return true;
}
