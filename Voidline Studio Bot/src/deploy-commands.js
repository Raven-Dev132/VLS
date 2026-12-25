import { REST, Routes } from 'discord.js';
import { config } from './config.js';
import { readdir } from 'node:fs/promises';
if (!config.token || !config.clientId || !config.guildId) {
  throw new Error('أكمل DISCORD_TOKEN و CLIENT_ID و GUILD_ID في .env');
}
const files = (await readdir(new URL('./commands/', import.meta.url))).filter(f => f.endsWith('.js'));
const commands = [];
for (const file of files) {
  const mod = await import(`./commands/${file}`);
  if (mod.default?.data) commands.push(mod.default.data.toJSON());
}
const rest = new REST({ version: '10' }).setToken(config.token);
await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commands });
console.log(`<:emoji_39:1581917777814626334> تم تسجيل ${commands.length} أمرًا في السيرفر.`);
