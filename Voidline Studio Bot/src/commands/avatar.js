import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { config } from '../config.js';
export default {data:new SlashCommandBuilder().setName('avatar').setDescription('عرض صورة عضو').addUserOption(o=>o.setName('member').setDescription('العضو').setRequired(false)),
async execute(i){const u=i.options.getUser('member')||i.user;const e=new EmbedBuilder().setColor(config.color).setTitle(`صورة ${u.tag}`).setImage(u.displayAvatarURL({size:1024}));await i.reply({embeds:[e],ephemeral:true});}};
