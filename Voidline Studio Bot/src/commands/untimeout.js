import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default {data:new SlashCommandBuilder().setName('untimeout').setDescription('إزالة التقييد المؤقت')
.addUserOption(o=>o.setName('member').setDescription('العضو').setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
async execute(i){const u=i.options.getUser('member'),m=await i.guild.members.fetch(u.id).catch(()=>null);
if(!m||!m.moderatable)return i.reply({content:'<:emoji_34:1581917583429341244> تعذر إزالة التقييد عن هذا العضو.',ephemeral:true});
await m.timeout(null,`إزالة التقييد بواسطة ${i.user.tag}`);await i.reply({embeds:[makeEmbed('تمت إزالة التقييد',`العضو: ${u}\nالمشرف: ${i.user}`)]});}};
