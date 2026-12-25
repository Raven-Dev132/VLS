import { logToGuild } from '../utils.js';
export default {name:'messageUpdate',async execute(oldM,newM){if(!newM.guild||newM.author?.bot||oldM.content===newM.content)return;await logToGuild(newM.guild,'تعديل رسالة',`الكاتب: ${newM.author}\nالقناة: ${newM.channel}\nقبل: ${(oldM.content||'').slice(0,400)}\nبعد: ${(newM.content||'').slice(0,400)}`);}};
