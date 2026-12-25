import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { makeEmbed, logToGuild } from '../utils.js';
export default {data:new SlashCommandBuilder().setName('unlock').setDescription('فتح القناة الحالية').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
async execute(i){await i.channel.permissionOverwrites.edit(i.guild.roles.everyone,{SendMessages:null});await i.reply({embeds:[makeEmbed('تم فتح القناة',`بواسطة ${i.user}`)]});}};
