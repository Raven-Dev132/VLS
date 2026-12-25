import { logToGuild } from '../utils.js';
export default {name:'guildMemberRemove',async execute(member){await logToGuild(member.guild,'مغادرة عضو',`${member.user.tag} (${member.id})`);}};
