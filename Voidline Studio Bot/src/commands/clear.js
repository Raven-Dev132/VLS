import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default {data:new SlashCommandBuilder().setName('clear').setDescription('حذف عدد من الرسائل الحديثة')
.addIntegerOption(o=>o.setName('amount').setDescription('عدد الرسائل من 1 إلى 100').setMinValue(1).setMaxValue(100).setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
async execute(i){const n=i.options.getInteger('amount');const deleted=await i.channel.bulkDelete(n,true);
await i.reply({embeds:[makeEmbed('<:emoji_39:1581917777814626334> تم تنظيف القناة',`تم حذف ${deleted.size} رسالة حديثة.`)],ephemeral:true});}};
