import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default {data:new SlashCommandBuilder().setName('announce').setDescription('إرسال إعلان إلى قناة')
.addChannelOption(o=>o.setName('channel').setDescription('القناة').addChannelTypes(ChannelType.GuildText).setRequired(true))
.addStringOption(o=>o.setName('text').setDescription('نص الإعلان').setRequired(true))
.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
async execute(i){const ch=i.options.getChannel('channel');await ch.send({embeds:[makeEmbed('إعلان رسمي',i.options.getString('text'))]});await i.reply({content:'<:emoji_39:1581917777814626334> تم إرسال الإعلان.',ephemeral:true});}};
