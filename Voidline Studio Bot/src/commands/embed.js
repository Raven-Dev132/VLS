
import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} from 'discord.js';

import { makeEmbed } from '../utils.js';

export default {
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('إرسال Embed مخصص')

    .addStringOption(option =>
      option
        .setName('title')
        .setDescription('العنوان')
        .setRequired(true)
    )

    .addStringOption(option =>
      option
        .setName('text')
        .setDescription('المحتوى')
        .setRequired(true)
    )

    .addStringOption(option =>
      option
        .setName('image')
        .setDescription('رابط الصورة (اختياري)')
        .setRequired(false)
    )

    .addBooleanOption(option =>
      option
        .setName('everyone')
        .setDescription('منشن جميع أعضاء السيرفر')
        .setRequired(false)
    )

    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageMessages
    ),

  async execute(i) {
    const title = i.options.getString('title');
    const text = i.options.getString('text');
    const image = i.options.getString('image');
    const everyone = i.options.getBoolean('everyone') ?? false;

    if (
      everyone &&
      !i.memberPermissions?.has(
        PermissionFlagsBits.MentionEveryone
      )
    ) {
      return i.reply({
        content: 'لا تملك صلاحية منشن الجميع.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = makeEmbed(title, text);

    if (image) {
      try {
        const url = new URL(image);

        if (!['http:', 'https:'].includes(url.protocol)) {
          throw new Error('Invalid image URL');
        }

        embed.setImage(url.toString());
      } catch {
        return i.reply({
          content: 'رابط الصورة غير صالح.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    await i.channel.send({
      content: everyone ? '@everyone' : undefined,
      embeds: [embed],
      allowedMentions: {
        parse: everyone ? ['everyone'] : [],
      },
    });

    await i.reply({
      content: '<:emoji_39:1581917777814626334> تم إرسال Embed بنجاح',
      flags: MessageFlags.Ephemeral,
    });
  },
};
