import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default {data:new SlashCommandBuilder().setName('lock').setDescription('قفل القناة الحالية').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
async execute(i){if(!i.channel.isTextBased()||!i.channel.permissionOverwrites)return i.reply({content:'هذه القناة لا تدعم القفل.',ephemeral:true});
await i.channel.permissionOverwrites.edit(i.guild.roles.everyone,{SendMessages:false});await i.reply({embeds:[makeEmbed('<:emoji_39:1581917777814626334> تم قفل القناة',`بواسطة ${i.user}`)]});}};
