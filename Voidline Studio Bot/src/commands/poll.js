import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default {data:new SlashCommandBuilder().setName('poll').setDescription('إنشاء تصويت')
.addStringOption(o=>o.setName('question').setDescription('السؤال').setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
async execute(i){const q=i.options.getString('question');const m=await i.reply({embeds:[makeEmbed('📊 تصويت',q)],fetchReply:true});await m.react('👍');await m.react('👎');}};
