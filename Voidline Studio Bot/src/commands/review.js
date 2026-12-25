
import {
    SlashCommandBuilder,
    MessageFlags,
  } from 'discord.js';
  
  import db from '../database.js';
  import { config } from '../config.js';
  import { makeEmbed, logToGuild } from '../utils.js';
  import { createReviewLikeRow } from '../systems/reviewLikes.js';
  
  export default {
    data: new SlashCommandBuilder()
      .setName('review')
      .setDescription('إرسال تقييم للسيرفر')
      .addIntegerOption(option =>
        option
          .setName('rating')
          .setDescription('التقييم من 1 إلى 5')
          .setMinValue(1)
          .setMaxValue(5)
          .setRequired(true)
      )
      .addStringOption(option =>
        option
          .setName('text')
          .setDescription('اكتب تقييمك')
          .setRequired(true)
      ),
  
    async execute(interaction) {
      const rating = interaction.options.getInteger('rating');
      const text = interaction.options.getString('text');
  
      const result = db.prepare(`
        INSERT INTO reviews (guild_id, user_id, rating, review)
        VALUES (?, ?, ?, ?)
      `).run(
        interaction.guildId,
        interaction.user.id,
        rating,
        text
      );
  
      const reviewId = Number(result.lastInsertRowid);
  
      const avatar = interaction.user.displayAvatarURL({
        size: 256,
      });
  
      const embed = makeEmbed(
        'تقييم جديد',
        `**العضو:** ${interaction.user}\n` +
        `**التقييم:** ${'⭐'.repeat(rating)}\n\n` +
        `${text}`
      );
  
      embed.setAuthor({
        name: interaction.user.username,
        iconURL: avatar,
      });
  
      embed.setThumbnail(avatar);
  
      const channel = config.channels.reviews
        ? await interaction.guild.channels
            .fetch(config.channels.reviews)
            .catch(() => null)
        : interaction.channel;
  
      if (!channel || !channel.isTextBased()) {
        return interaction.reply({
          content: '<:emoji_34:1581917583429341244> تعذر العثور على قناة التقييمات.',
          flags: MessageFlags.Ephemeral,
        });
      }
  
      await channel.send({
        embeds: [embed],
        components: [createReviewLikeRow(reviewId, 0)],
      });
  
      await interaction.reply({
        content: 'شكرًا لك! تم نشر تقييمك بنجاح<:emoji_39:1581917777814626334>',
        flags: MessageFlags.Ephemeral,
      });
    },
  };
  