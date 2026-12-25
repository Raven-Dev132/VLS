import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import db from '../database.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default { data:new SlashCommandBuilder().setName('warnings').setDescription('عرض تحذيرات عضو')
.addUserOption(o=>o.setName('member').setDescription('العضو').setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
async execute(i){const u=i.options.getUser('member');const rows=db.prepare('SELECT id,reason,moderator_id,created_at FROM warnings WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 10').all(i.guildId,u.id);
await i.reply({embeds:[makeEmbed(`تحذيرات ${u.tag}`,rows.length?rows.map(x=>`#${x.id} — ${x.reason} (بواسطة <@${x.moderator_id}>)`).join('\\n'):'لا توجد تحذيرات.')],ephemeral:true});}};
