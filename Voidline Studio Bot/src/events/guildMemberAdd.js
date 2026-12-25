
import { config } from '../config.js';
import { makeEmbed, logToGuild } from '../utils.js';
import { getInviter } from '../systems/invites.js';

const WELCOME_IMAGE =
  'https://cdn.discordapp.com/attachments/1581241503412649994/1581327997506424942/image0.jpg?ex=6b1eb5f6&is=6b1d6476&hm=fe9a8e9e547149066002e75970255d7ca4a0bf4f785e5cc79c2df37b4206c815';

export default {
  name: 'guildMemberAdd',

  async execute(member) {
    if (config.roles.autorole) {
      await member.roles.add(config.roles.autorole).catch(() => {});
    }

    if (config.channels.welcome) {
      const channel = await member.guild.channels
        .fetch(config.channels.welcome)
        .catch(() => null);

      if (channel) {
        const inviter = await getInviter(member.guild);

        const joinedAt = Math.floor(
          member.joinedTimestamp / 1000
        );

        const embed = makeEmbed(
          '<:vl_user:1581332159837372456> عضو جديد انضم إلى Voidline Studio',
          [
            `**العضو:** ${member}`,
            `**الاسم:** ${member.user.globalName || member.user.username}`,
            `**وقت الانضمام:** <t:${joinedAt}:F>`,
            `**من قام بدعوته:** ${inviter ? `<@${inviter.id}>` : 'غير معروف'}`,
          ].join('\n')
        );

        embed.setThumbnail(member.user.displayAvatarURL({ size: 256 }));
        embed.setImage(WELCOME_IMAGE);

        await channel.send({
          content: `أهلًا وسهلًا ${member} <:emoji_44:1581918091032666223>`,
          embeds: [embed],
        });
      }
    }

    await logToGuild(
      member.guild,
      'انضمام عضو',
      `${member.user.tag} (${member.id})`
    );
  },
};
