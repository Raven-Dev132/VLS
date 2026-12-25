import { SlashCommandBuilder } from 'discord.js';
export default { data: new SlashCommandBuilder().setName('ping').setDescription('اختبار استجابة البوت'),
async execute(i) { await i.reply({ content: `🏓 Pong! ${Math.max(0, i.client.ws.ping)}ms`, flags: 64 }); } };
