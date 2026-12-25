import 'dotenv/config';

const color = Number.parseInt(
  (process.env.BOT_COLOR || '#B0122B').replace('#', ''),
  16
);

const guildId = process.env.DISCORD_GUILD_ID || process.env.GUILD_ID;
const ticketCategoryId =
  process.env.DISCORD_TICKET_CATEGORY_ID ||
  process.env.TICKET_CATEGORY_ID ||
  '1554034698106306600';
const adminRoleId =
  process.env.DISCORD_ADMIN_ROLE_ID ||
  process.env.TICKET_STAFF_ROLE_ID ||
  '1570833955345797171';

export const config = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  guildId,
  name: process.env.BOT_NAME || 'Voidline Studio',
  color: Number.isFinite(color) ? color : 0xB0122B,

  channels: {
    logs: process.env.LOG_CHANNEL_ID || '1570832715136106519',
    welcome: process.env.WELCOME_CHANNEL_ID || '1554032233197862942',
    reviews: process.env.REVIEW_CHANNEL_ID || '1554035564737470554',
    ticketsCategory: ticketCategoryId,
    ticketsPanel: process.env.TICKET_PANEL_CHANNEL_ID || '1554102577438654515',
    VoidlineStudioApplications:
      process.env.MANAGEMENT_APPLICATION_CHANNEL_ID ||
      process.env.APPLICATIONS_CHANNEL_ID
  },

  roles: {
    ticketStaff: process.env.TICKET_STAFF_ROLE_ID || adminRoleId,
    autorole: process.env.AUTOROLE_ID || '1554031332865081427',
    botRole: '1554074400255512616',
    VoidlineStudioAdmin: adminRoleId,
    VoidlineStudioReviewer: process.env.REVIEWER_ROLE_ID || '1554057065171783741',
    VoidlineStudioAccepted:
      process.env.MANAGEMENT_ACCEPTED_ROLE_IDS ||
      process.env.ACCEPTED_ROLE_ID,
    VoidlineStudioRejected:
      process.env.MANAGEMENT_REJECTED_ROLE_ID ||
      process.env.REJECTED_ROLE_ID
  },

  VoidlineStudio: {
    bridgePort: Number(process.env.VOIDLINESTUDIO_BRIDGE_PORT || 3101),
    bridgeSecret: process.env.VOIDLINESTUDIO_BRIDGE_SECRET,
    guildId,
    ticketCategoryId,
    adminRoleId,
    adminIds: (process.env.ADMIN_DISCORD_IDS || '')
      .split(',')
      .map(id => id.trim())
      .filter(id => /^\d{17,20}$/.test(id)),
    securityRoleId: '1576653287741194431',
    securityOwnerId: '1584125182774091806',
    securityAlertChannelId: '1584124569642344539'
  },

  automod: {
    blockInvites: process.env.BLOCK_INVITES !== 'false',
    blockLinks: process.env.BLOCK_LINKS === 'true',
    maxMentions: Number(process.env.MAX_MENTIONS || 5),
    duplicateWindowMs: 8000
  }
};
