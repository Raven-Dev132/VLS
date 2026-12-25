import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { config } from '../config.js';
export default {data:new SlashCommandBuilder().setName('roleinfo').setDescription('عرض معلومات رتبة').addRoleOption(o=>o.setName('role').setDescription('الرتبة').setRequired(true)),
async execute(i){const r=i.options.getRole('role');const e=new EmbedBuilder().setColor(config.color).setTitle(`معلومات الرتبة: ${r.name}`).addFields({name:'المعرف',value:r.id},{name:'عدد الأعضاء',value:String(r.members.size),inline:true},{name:'اللون',value:r.hexColor,inline:true},{name:'منشن',value:`${r}`});await i.reply({embeds:[e],ephemeral:true});}};
