
const inviteCache = new Map();

export async function initializeInvites(client) {
  for (const guild of client.guilds.cache.values()) {
    try {
      const invites = await guild.invites.fetch();
      inviteCache.set(guild.id, invites);
    } catch (error) {
      console.error(`<:emoji_34:1581917583429341244> تعذر تحميل دعوات ${guild.name}:`, error.message);
    }
  }
}

export async function getInviter(guild) {
  try {
    const previousInvites = inviteCache.get(guild.id);

    const currentInvites = await guild.invites.fetch();

    let usedInvite = null;

    if (previousInvites) {
      usedInvite = currentInvites.find(invite => {
        const oldInvite = previousInvites.get(invite.code);

        return oldInvite &&
          (invite.uses ?? 0) > (oldInvite.uses ?? 0);
      });
    }

    inviteCache.set(guild.id, currentInvites);

    return usedInvite?.inviter ?? null;
  } catch (error) {
    console.error('خطأ في تتبع الدعوات:', error.message);
    return null;
  }
}

export async function refreshInvites(guild) {
  try {
    const invites = await guild.invites.fetch();
    inviteCache.set(guild.id, invites);
  } catch (error) {
    console.error('<:emoji_34:1581917583429341244> تعذر تحديث الدعوات:', error.message);
  }
}
