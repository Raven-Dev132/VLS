import {
  SlashCommandBuilder,
  MessageFlags,
  PermissionFlagsBits,
  AttachmentBuilder
} from 'discord.js';

import {
  createInvoice,
  getInvoice,
  getInvoiceDelivery,
  markInvoiceDelivery
} from '../systems/invoices/invoiceManager.js';

import { createInvoicePDF } from '../systems/invoices/invoicePDF.js';
import { makeEmbed, logToGuild } from '../utils.js';
import { config } from '../config.js';

function isVoidlineAdmin(interaction) {
  return Boolean(
    config.VoidlineStudio.adminIds.includes(interaction.user.id) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
    interaction.member?.roles?.cache?.has(config.VoidlineStudio.adminRoleId)
  );
}

export default {
  data: new SlashCommandBuilder()
    .setName('invoice')
    .setDescription('إنشاء فاتورة جديدة')
    .addUserOption(option =>
      option.setName('customer')
        .setDescription('العميل الذي ستصدر له الفاتورة')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('product')
        .setDescription('اسم المنتج أو الخدمة')
        .setRequired(true)
    )
    .addIntegerOption(option =>
      option.setName('quantity')
        .setDescription('الكمية')
        .setMinValue(1)
        .setMaxValue(100000)
        .setRequired(true)
    )
    .addNumberOption(option =>
      option.setName('price')
        .setDescription('سعر الوحدة بالدولار')
        .setMinValue(0.01)
        .setRequired(true)
    )
    .addNumberOption(option =>
      option.setName('discount')
        .setDescription('الخصم بالدولار (اختياري)')
        .setMinValue(0)
        .setRequired(false)
    )
    .addStringOption(option =>
      option.setName('notes')
        .setDescription('ملاحظات الفاتورة (اختياري)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!isVoidlineAdmin(interaction)) {
      return interaction.reply({
        content: 'ليس لديك صلاحية إنشاء الفواتير.',
        flags: MessageFlags.Ephemeral
      });
    }

    const customer = interaction.options.getUser('customer');
    const product = interaction.options.getString('product');
    const quantity = interaction.options.getInteger('quantity');
    const price = interaction.options.getNumber('price');
    const discount = interaction.options.getNumber('discount') ?? 0;
    const notes = interaction.options.getString('notes');

    if (customer.bot) {
      return interaction.reply({
        content: 'لا يمكن إصدار فاتورة لحساب بوت.',
        flags: MessageFlags.Ephemeral
      });
    }

    const unitPriceCents = Math.round(price * 100);
    const discountCents = Math.round(discount * 100);

    if (
      !Number.isSafeInteger(unitPriceCents) ||
      !Number.isSafeInteger(discountCents)
    ) {
      return interaction.reply({
        content: 'قيمة السعر أو الخصم غير صالحة.',
        flags: MessageFlags.Ephemeral
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const invoiceId = createInvoice({
        guildId: interaction.guildId,
        customerId: customer.id,
        createdBy: interaction.user.id,
        items: [{ name: product, quantity, unitPriceCents }],
        discountCents,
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
      console.error('Invoice creation error:', error);
      await interaction.editReply({
        content: 'حدث خطأ أثناء إنشاء الفاتورة. راجع سجل تشغيل البوت.'
      });
    }
  }
};
