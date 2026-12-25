import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default {data:new SlashCommandBuilder().setName('timeout').setDescription('تقييد عضو مؤقتًا')
.addUserOption(o=>o.setName('member').setDescription('العضو').setRequired(true))
.addIntegerOption(o=>o.setName('minutes').setDescription('المدة بالدقائق (1 إلى 40320)').setMinValue(1).setMaxValue(40320).setRequired(true))
.addStringOption(o=>o.setName('reason').setDescription('السبب').setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
async execute(i){const u=i.options.getUser('member'),m=await i.guild.members.fetch(u.id).catch(()=>null),mins=i.options.getInteger('minutes'),r=i.options.getString('reason');
if(!m||!m.moderatable||u.id===i.user.id)return i.reply({content:'<:emoji_34:1581917583429341244>تعذر تقييد العضو. تحقق من الرتب والصلاحيات.',ephemeral:true});
const moderator=await i.guild.members.fetch(i.user.id);if(i.user.id!==i.guild.ownerId&&moderator.roles.highest.comparePositionTo(m.roles.highest)<=0)return i.reply({content:'رتبة العضو مساوية لرتبتك أو أعلى.',ephemeral:true});
await m.timeout(mins*60000,r);await i.reply({embeds:[makeEmbed('<:emoji_39:1581917777814626334> تم تقييد عضو',`العضو: ${u}\nالمدة: ${mins} دقيقة\nالسبب: ${r}`)]});await logToGuild(i.guild,'تقييد مؤقت',`${u} بواسطة ${i.user} لمدة ${mins} دقيقة`);}};
