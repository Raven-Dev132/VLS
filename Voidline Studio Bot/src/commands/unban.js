import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default {data:new SlashCommandBuilder().setName('unban').setDescription('فك حظر مستخدم باستخدام ID')
.addStringOption(o=>o.setName('user_id').setDescription('معرف المستخدم').setRequired(true))
.addStringOption(o=>o.setName('reason').setDescription('السبب').setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
async execute(i){const id=i.options.getString('user_id'),r=i.options.getString('reason');
if(!/^\\d{17,20}$/.test(id))return i.reply({content:'معرف المستخدم غير صحيح.',ephemeral:true});
const ban=await i.guild.bans.fetch(id).catch(()=>null);if(!ban)return i.reply({content:'هذا المستخدم غير موجود في قائمة الحظر.',ephemeral:true});
await i.guild.members.unban(id,r);await i.reply({embeds:[makeEmbed('<:emoji_39:1581917777814626334> تم فك الحظر',`المستخدم: <@${id}> (${id})\nالمشرف: ${i.user}\nالسبب: ${r}`)]});}};
