import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default {data:new SlashCommandBuilder().setName('slowmode').setDescription('تحديد الوضع البطيء بالثواني')
.addIntegerOption(o=>o.setName('seconds').setDescription('0 إلى 21600').setMinValue(0).setMaxValue(21600).setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
async execute(i){const s=i.options.getInteger('seconds');await i.channel.setRateLimitPerUser(s);await i.reply({embeds:[makeEmbed('<:emoji_39:1581917777814626334> تم تحديث الوضع البطيء',`المدة: ${s} ثانية`)]});}};
