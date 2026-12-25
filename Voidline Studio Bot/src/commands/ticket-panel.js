
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
  } from 'discord.js';
  
  import { makeEmbed, logToGuild } from '../utils.js';
  
  const TICKET_IMAGE =
    'https://cdn.discordapp.com/attachments/1581241503412649994/1581711474894569563/EF94117A-FF3D-4A87-ADF4-179B006D5175.png?ex=6b2366da&is=6b22155a&hm=528ba41daf75ec70ceaf209d895de5ef4f66cecf04fb0e4bd249b1974c282d97&';
  
  export default {
    data: new SlashCommandBuilder()
      .setName('ticket-panel')
      .setDescription('نشر لوحة التذاكر')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  
    async execute(i) {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('ticket:create')
          .setLabel('Open Ticket')
          .setEmoji('<:emoji_36:1581917690577293383>')
          .setStyle(ButtonStyle.Secondary)
      );
  
      const embed = makeEmbed(
        'Voidline Studio Tickets',
        '<:emoji_27:1581917339354669106>اضغط الزر أدناه لفتح تذكرة خاصة مع فريق الدعم.'
      );
  
      embed.setImage(TICKET_IMAGE);
  
      await i.reply({
        content: '@everyone',
        embeds: [embed],
        components: [row],
        allowedMentions: {
          parse: ['everyone'],
        },
      });
    },
  };
  