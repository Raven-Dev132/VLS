
import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags,
  } from 'discord.js';
  
  import db from '../database.js';
  
export function createReviewLikeRow(reviewId, count = 0) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`review_like:${reviewId}`)
      .setLabel(String(count))
      .setEmoji('👍')
      .setStyle(ButtonStyle.Secondary)
  );
}
  
  export async function handleReviewLike(interaction) {
    const reviewId = Number(interaction.customId.split(':')[1]);
  
    if (!Number.isSafeInteger(reviewId) || reviewId <= 0) {
      return interaction.reply({
        content: '<:emoji_43:1581918059805933742> معرّف التقييم غير صالح.',
        flags: MessageFlags.Ephemeral,
      });
    }
  
    const review = db.prepare(`
      SELECT id FROM reviews
      WHERE id = ? AND guild_id = ?
    `).get(reviewId, interaction.guildId);
  
    if (!review) {
      return interaction.reply({
        content: 'هذا التقييم غير موجود.',
        flags: MessageFlags.Ephemeral,
      });
    }
  
    const result = db.prepare(`
      INSERT OR IGNORE INTO review_likes
        (review_id, guild_id, user_id)
      VALUES (?, ?, ?)
    `).run(reviewId, interaction.guildId, interaction.user.id);
  
    if (result.changes === 0) {
      return interaction.reply({
        content: 'لقد أعجبت بهذا التقييم من قبل <:emoji_34:1581917583429341244>',
        flags: MessageFlags.Ephemeral,
      });
    }
  
    const count = db.prepare(`
      SELECT COUNT(*) AS total
      FROM review_likes
      WHERE review_id = ?
    `).get(reviewId).total;
  
    await interaction.update({
      components: [createReviewLikeRow(reviewId, count)],
    });
  }
  