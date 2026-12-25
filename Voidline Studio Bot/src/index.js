import { Client, GatewayIntentBits, Partials, Collection } from 'discord.js';
import { readdir } from 'node:fs/promises';
import { config } from './config.js';
import db from './database.js';
import { handleButton, handleModal } from './systems/tickets.js';
import { handleReviewLike } from './systems/reviewLikes.js';
import {
  initializeInvites,
  refreshInvites,
} from './systems/invites.js';
import {
  handleInvoiceButton,
  handleInvoiceModal,
} from './systems/invoices/invoiceInteractions.js';
import { startVoidlineStudioBridge } from './systems/VoidlineStudio/bridge.js';
import { handleOrderTicketButton } from './systems/VoidlineStudio/orderTickets.js';

if (!config.token) throw new Error('ÙŠØ±Ø¬Ù‰ Ø¶Ø¨Ø· DISCORD_TOKEN ÙÙŠ .env');
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration],
  partials: [Partials.Channel, Partials.Message, Partials.User]
});
client.commands = new Collection();
for (const file of (await readdir(new URL('./commands/', import.meta.url))).filter(f => f.endsWith('.js'))) {
  const mod = await import(`./commands/${file}`);
  if (mod.default?.data && mod.default?.execute) client.commands.set(mod.default.data.name, mod.default);
}
for (const file of (await readdir(new URL('./events/', import.meta.url))).filter(f => f.endsWith('.js'))) {
  const mod = await import(`./events/${file}`);
  if (mod.default?.name && mod.default?.execute) {
    const handler = (...args) => mod.default.execute(...args, client);
    client[mod.default.once ? 'once' : 'on'](mod.default.name, handler);
  }
}
client.once('clientReady', async () => {
  startVoidlineStudioBridge(client);
  await initializeInvites(client);

  const botRoleId = config.roles.botRole;

if (botRoleId) {
  for (const guild of client.guilds.cache.values()) {
    try {
      const botMember = await guild.members.fetchMe();

      if (!botMember.roles.cache.has(botRoleId)) {
        await botMember.roles.add(botRoleId);
        console.log(`<:emoji_39:1581917777814626334> ØªÙ… Ù…Ù†Ø­ Ø§Ù„Ø¨ÙˆØª Ø§Ù„Ø±ØªØ¨Ø© ÙÙŠ ${guild.name}`);
      }
    } catch (error) {
      console.error(`<:emoji_43:1581918059805933742> ØªØ¹Ø°Ø± Ù…Ù†Ø­ Ø±ØªØ¨Ø© Ø§Ù„Ø¨ÙˆØª ÙÙŠ ${guild.name}:`, error.message);
    }
  }
}

  console.log('â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€');
  console.log(`ØªÙ… ØªØ´ØºÙŠÙ„ ${config.name} Ø¨Ù†Ø¬Ø§Ø­`);
  console.log(`Ø§Ù„Ø­Ø³Ø§Ø¨: ${client.user.tag}`);
  console.log('Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª: SQLite Ø¬Ø§Ù‡Ø²Ø©');
  console.log(`Ø§Ù„Ø£ÙˆØ§Ù…Ø± Ø§Ù„Ù…Ø­Ù…Ù„Ø©: ${client.commands.size}`);
  console.log('â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€');
});


client.on('interactionCreate', async interaction => {

  // Ø£ÙˆØ§Ù…Ø± Slash
  if (interaction.isChatInputCommand()) {
    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    try {
      await command.execute(interaction, client);
    } catch (error) {
      console.error(error);

      const payload = {
        content: 'Ø­Ø¯Ø« Ø®Ø·Ø£ Ø£Ø«Ù†Ø§Ø¡ ØªÙ†ÙÙŠØ° Ø§Ù„Ø£Ù…Ø±.',
        flags: 64,
      };

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload).catch(() => {});
      } else {
        await interaction.reply(payload).catch(() => {});
      }
    }
  }

  // Ø§Ù„Ø£Ø²Ø±Ø§Ø±
  else if (interaction.isButton()) {

    // Ø²Ø± Ø¥Ø¹Ø¬Ø§Ø¨ Ø§Ù„ØªÙ‚ÙŠÙŠÙ…
    if (interaction.customId.startsWith('review_like:')) {
      await handleReviewLike(interaction).catch(async error => {
        console.error(error);

        if (!interaction.replied && !interaction.deferred) {
          await interaction.reply({
            content: 'Ø­Ø¯Ø« Ø®Ø·Ø£ Ø£Ø«Ù†Ø§Ø¡ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¥Ø¹Ø¬Ø§Ø¨.',
            flags: 64,
          }).catch(() => {});
        }
      });
    }

    // Ø£Ø²Ø±Ø§Ø± Ø§Ù„ÙÙˆØ§ØªÙŠØ±
    else if (interaction.customId.startsWith('invoice:')) {
      await handleInvoiceButton(interaction).catch(async error => {
        console.error('Invoice button error:', error);

        if (!interaction.replied && !interaction.deferred) {
          await interaction.reply({
            content: 'Ø­Ø¯Ø« Ø®Ø·Ø£ Ø£Ø«Ù†Ø§Ø¡ ÙØªØ­ Ù†Ø¸Ø§Ù… Ø§Ù„ÙÙˆØ§ØªÙŠØ±.',
            flags: 64,
          }).catch(() => {});
        }
      });
    }

// Ø£Ø²Ø±Ø§Ø± ØªØ°Ø§ÙƒØ± Ø·Ù„Ø¨Ø§Øª Ø§Ù„Ù…ØªØ¬Ø±
else if (interaction.customId.startsWith('VoidlineStudio_')) {
  await handleOrderTicketButton(interaction).catch(async error => {
    console.error('Order ticket button error:', error);

    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: '\u062d\u062f\u062b \u062e\u0637\u0623 \u0623\u062b\u0646\u0627\u0621 \u0625\u062f\u0627\u0631\u0629 \u062a\u0630\u0643\u0631\u0629 \u0627\u0644\u0637\u0644\u0628.',
        flags: 64
      }).catch(() => {});
    }
  });
}

// Ø£Ø²Ø±Ø§Ø± ØªØ°Ø§ÙƒØ± Ø§Ù„Ø§Ø³ØªÙØ³Ø§Ø±Ø§Øª ÙˆØ§Ù„Ø¯Ø¹Ù… Ø§Ù„ÙÙ†ÙŠ
else {
  await handleButton(interaction, client).catch(console.error);
}
  }

  // Ø§Ù„Ù†ÙˆØ§ÙØ° Ø§Ù„ØªÙØ§Ø¹Ù„ÙŠØ©
  else if (interaction.isModalSubmit()) {

    // Ù†Ø§ÙØ°Ø© Ø¥Ù†Ø´Ø§Ø¡ Ø§Ù„ÙØ§ØªÙˆØ±Ø©
    if (interaction.customId === 'invoice:create:modal') {
      await handleInvoiceModal(interaction).catch(async error => {
        console.error('Invoice modal error:', error);

        if (!interaction.replied && !interaction.deferred) {
          await interaction.reply({
            content: 'Ø­Ø¯Ø« Ø®Ø·Ø£ Ø£Ø«Ù†Ø§Ø¡ Ø¥Ù†Ø´Ø§Ø¡ Ø§Ù„ÙØ§ØªÙˆØ±Ø©.',
            flags: 64,
          }).catch(() => {});
        }
      });
    }

    // Ù†Ø§ÙØ°Ø© ØªØºÙŠÙŠØ± Ø§Ø³Ù… Ø§Ù„ØªØ°ÙƒØ±Ø©
    else {
      await handleModal(interaction).catch(console.error);
    }
  }

});

client.on('inviteCreate', invite => {
  refreshInvites(invite.guild);
});

client.on('inviteDelete', invite => {
  refreshInvites(invite.guild);
});

client.on('error', console.error);
process.on('unhandledRejection', console.error);

void db;

client.login(config.token);
