
import { config } from '../config.js';
import { EmbedBuilder } from 'discord.js';
import { logToGuild } from '../utils.js';

const recent = new Map();

export default {
  name: 'messageCreate',

  async execute(message) {
    if (!message.guild || message.author.bot) return;

    const text = message.content || '';

    const invites = /discord\.gg\/|discord(?:app)?\.com\/invite\//i.test(text);
    const links = /https?:\/\//i.test(text);

    const mentions =
      message.mentions.users.size +
      message.mentions.roles.size;

    const now = Date.now();
    const key = `${message.guild.id}:${message.author.id}`;
    const prev = recent.get(key);

    let reason = '';

    if (config.automod.blockInvites && invites) {
      reason = 'روابط دعوات Discord غير مسموحة';
    } else if (config.automod.blockLinks && links) {
      reason = 'الروابط غير مسموحة';
    } else if (mentions > config.automod.maxMentions) {
      reason = 'منشن جماعي';
    } else if (
      prev &&
      prev.text === text &&
      now - prev.time < config.automod.duplicateWindowMs
    ) {
      reason = 'رسائل مكررة';
    }

    recent.set(key, { text, time: now });

    if (reason) {
      if (message.member?.permissions.has('ManageMessages')) return;

      await message.delete().catch(() => {});

      await message.channel.send({
        content: `${message.author} <:emoji_39:1581917777814626334> تم حذف رسالتك: ${reason}.`,
      }).then(m => {
        setTimeout(() => m.delete().catch(() => {}), 5000);
      }).catch(() => {});

      await logToGuild(
        message.guild,
        'إجراء الحماية التلقائية',
        `العضو: ${message.author}\nالسبب: ${reason}`
      );
    }

    // VOIDLINESTUDIO_DIRECT_REVIEW
    if (reason) return;

    if (message.channel.id !== config.channels?.reviews) return;

    const reviewText = message.content?.trim();

    if (!reviewText) return;

    try {
      const avatarUrl = message.author.displayAvatarURL({
        extension: "png",
        size: 256
      });

      const displayName =
        message.member?.displayName || message.author.username;

      const embed = new EmbedBuilder()
        .setColor(config.color)
        .setAuthor({
          name: displayName,
          iconURL: avatarUrl
        })
        .setTitle("Customer Review")
        .setDescription(
          "\u2B50\u2B50\u2B50\u2B50\u2B50\n\n" + reviewText
        )
        .setFooter({
          text: "VOIDLINESTUDIO • CUSTOMER REVIEWS"
        })
        .setTimestamp();

      await message.channel.send({
        content: "<@" + message.author.id + ">",
        embeds: [embed],
        allowedMentions: {
          parse: [],
          users: [message.author.id]
        }
      });

      await message.delete().catch(error => {
        console.error(
          "[VoidlineStudio Reviews] Could not delete original message:",
          error.message
        );
      });
    } catch (error) {
      console.error(
        "[VoidlineStudio Reviews] Failed to publish Discord review:",
        error
      );
    }

  },
};
