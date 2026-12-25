import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { config } from '../config.js';
export default {data:new SlashCommandBuilder().setName('userinfo').setDescription('عرض معلومات عضو').addUserOption(o=>o.setName('member').setDescription('العضو').setRequired(false)),
async execute(i){const u=i.options.getUser('member')||i.user,m=await i.guild.members.fetch(u.id).catch(()=>null);const e=new EmbedBuilder().setColor(config.color).setTitle(`معلومات ${u.tag}`).setThumbnail(u.displayAvatarURL()).addFields({name:'المعرف',value:u.id},{name:'تاريخ إنشاء الحساب',value:`<t:${Math.floor(u.createdTimestamp/1000)}:F>`},{name:'انضم للسيرفر',value:m?`<t:${Math.floor(m.joinedTimestamp/1000)}:F>`:'غير متاح'});await i.reply({embeds:[e],ephemeral:true});}};
