
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
  } from 'discord.js';
  
  import { createInvoicePanel } from '../systems/invoices/invoiceInteractions.js';
  
  export default {
    data: new SlashCommandBuilder()
      .setName('invoice-panel')
      .setDescription('نشر لوحة نظام الفواتير')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  
    async execute(interaction) {
      await interaction.reply(
        createInvoicePanel()
      );
    },
  };
  