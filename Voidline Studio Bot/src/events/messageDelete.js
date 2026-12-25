import { logToGuild } from '../utils.js';
export default {name:'messageDelete',async execute(message){if(!message.guild||message.author?.bot)return;await logToGuild(message.guild,'حذف رسالة',`الكاتب: ${message.author||'غير معروف'}\nالقناة: ${message.channel}\nالمحتوى: ${(message.content||'[لا يوجد نص]').slice(0,900)}`);}};
