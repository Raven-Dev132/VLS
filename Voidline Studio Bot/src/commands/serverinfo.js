import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { config } from '../config.js';
export default {data:new SlashCommandBuilder().setName('serverinfo').setDescription('عرض معلومات السيرفر'),
async execute(i){const g=i.guild;const e=new EmbedBuilder().setColor(config.color).setTitle(g.name).setThumbnail(g.iconURL()).addFields({name:'المعرف',value:g.id,inline:true},{name:'الأعضاء',value:String(g.memberCount),inline:true},{name:'تاريخ الإنشاء',value:`<t:${Math.floor(g.createdTimestamp/1000)}:D>`,inline:true});await i.reply({embeds:[e],ephemeral:true});}};
