import { EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { config } from './config.js';

export function makeEmbed(title, description) {
  return new EmbedBuilder().setColor(config.color).setTitle(title)
    .setDescription(description).setTimestamp();
}
export async function logToGuild(guild, title, description, file = null) {
  const id = config.channels.logs;
  if (!id) return;

  try {
    const channel = await guild.channels.fetch(id);

    if (!channel?.isTextBased()) return;

    await channel.send({
      embeds: [makeEmbed(title, description)],
      files: file ? [file] : [],
    });
  } catch (error) {
    console.error('فشل إرسال اللوق:', error);
  }
}
export function isStaff(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) ||
    interaction.user.id === interaction.guild?.ownerId;
}
