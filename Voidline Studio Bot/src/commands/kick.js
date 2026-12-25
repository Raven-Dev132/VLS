import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default { data:new SlashCommandBuilder().setName('kick').setDescription('طرد عضو')
.addUserOption(o=>o.setName('member').setDescription('العضو').setRequired(true))
.addStringOption(o=>o.setName('reason').setDescription('السبب').setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),
async execute(i){const u=i.options.getUser('member'),r=i.options.getString('reason'),m=await i.guild.members.fetch(u.id).catch(()=>null);
if(!m||!m.kickable||u.id===i.user.id)return i.reply({content:'<:emoji_34:1581917583429341244> تعذر تنفيذ الطرد؛ تحقق من العضو وترتيب الرتب والصلاحيات.',ephemeral:true});
const moderator=await i.guild.members.fetch(i.user.id);if(i.user.id!==i.guild.ownerId&&moderator.roles.highest.comparePositionTo(m.roles.highest)<=0)return i.reply({content:'رتبة العضو مساوية لرتبتك أو أعلى.',ephemeral:true});
await m.kick(r);await i.reply({embeds:[makeEmbed('<:emoji_39:1581917777814626334> تم طرد عضو',`العضو: ${u}\nالمشرف: ${i.user}\nالسبب: ${r}`)]});await logToGuild(i.guild,'تسجيل طرد',`${u} بواسطة ${i.user}: ${r}`);}};
