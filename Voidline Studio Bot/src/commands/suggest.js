import { SlashCommandBuilder } from 'discord.js';
import db from '../database.js';
import { makeEmbed, logToGuild } from '../utils.js';
import { config } from '../config.js';
export default {data:new SlashCommandBuilder().setName('suggest').setDescription('إرسال اقتراح')
.addStringOption(o=>o.setName('text').setDescription('الاقتراح').setRequired(true)),
async execute(i){const t=i.options.getString('text');const row=db.prepare('INSERT INTO suggestions(guild_id,user_id,content) VALUES(?,?,?)').run(i.guildId,i.user.id,t);
const target=config.channels.logs?await i.guild.channels.fetch(config.channels.logs).catch(()=>null):i.channel;
const m=await target.send({embeds:[makeEmbed(`اقتراح #${row.lastInsertRowid}`,`من: ${i.user}\n\n${t}`)]});await m.react('<:emoji_62:1582615424195891301>');await m.react('<:emoji_63:1582615524251279510>');await i.reply({content:'<:emoji_39:1581917777814626334> تم إرسال اقتراحك. شكرًا لمشاركتك!',ephemeral:true});}};
