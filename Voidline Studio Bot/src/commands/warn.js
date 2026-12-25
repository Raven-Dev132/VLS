import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import db from '../database.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default { data: new SlashCommandBuilder().setName('warn').setDescription('تسجيل تحذير لعضو')
.addUserOption(o=>o.setName('member').setDescription('العضو').setRequired(true))
.addStringOption(o=>o.setName('reason').setDescription('السبب').setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
async execute(i) {
 const u=i.options.getUser('member'), reason=i.options.getString('reason');
 if(u.id===i.user.id || u.bot) return i.reply({content:'لا يمكن تحذير هذا الحساب.',ephemeral:true});
 const row=db.prepare('INSERT INTO warnings(guild_id,user_id,moderator_id,reason) VALUES(?,?,?,?)').run(i.guildId,u.id,i.user.id,reason);
 await i.reply({embeds:[makeEmbed('<:emoji_39:1581917777814626334> تم تسجيل تحذير',`العضو: ${u}\nالمشرف: ${i.user}\nالسبب: ${reason}\nرقم التحذير: #${row.lastInsertRowid}`)]});
} };
