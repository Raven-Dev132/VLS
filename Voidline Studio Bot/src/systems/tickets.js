
import {
    ChannelType,
    PermissionFlagsBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    MessageFlags,
    AttachmentBuilder,
  } from 'discord.js';
  
  import db from '../database.js';
  import { config } from '../config.js';
  import { makeEmbed, logToGuild } from '../utils.js';

  async function createTranscript(channel) {
    const messages = [];
    let lastId;
  
    while (true) {
      const batch = await channel.messages.fetch({
        limit: 100,
        ...(lastId ? { before: lastId } : {}),
      });
  
      if (batch.size === 0) break;
  
      messages.push(...batch.values());
      lastId = batch.last().id;
  
      if (batch.size < 100) break;
    }
  
    messages.reverse();
  
    const escapeHtml = (value = '') =>
      String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
  
    const content = messages.map(message => {
      const attachments = [...message.attachments.values()]
        .map(file =>
          `<p><a href="${escapeHtml(file.url)}">${escapeHtml(file.name || 'مرفق')}</a></p>`
        ).join('');
  
      return `
        <article>
          <strong>${escapeHtml(message.author.tag)}</strong>
          <small>${escapeHtml(message.createdAt.toLocaleString('ar'))}</small>
          <p>${escapeHtml(message.content || '')}</p>
          ${attachments}
        </article>
      `;
    }).join('\n');
  
    const html = `<!DOCTYPE html>
  <html lang="ar" dir="rtl">
  <head>
  <meta charset="UTF-8">
  <title>Transcript - ${escapeHtml(channel.name)}</title>
  <style>
  body { background:#151515; color:#eee; font-family:Arial; padding:25px; }
  article { background:#242424; padding:15px; margin:12px 0; border-radius:10px; }
  small { color:#aaa; display:block; margin-top:5px; }
  p { white-space:pre-wrap; overflow-wrap:anywhere; }
  a { color:#65a9ff; }
  </style>
  </head>
  <body>
  <h2>محادثة التذكرة: ${escapeHtml(channel.name)}</h2>
  <p>عدد الرسائل: ${messages.length}</p>
  ${content}
  </body>
  </html>`;
  
    return new AttachmentBuilder(
      Buffer.from(html, 'utf8'),
      { name: `transcript-${channel.id}.html` }
    );
  }
  
  export async function handleButton(i) {
    if (i.customId === 'ticket:create') {
        await i.deferReply({
            flags: MessageFlags.Ephemeral,
          });
        const existing = db.prepare(
            "SELECT channel_id FROM tickets WHERE guild_id=? AND opener_id=? AND status='open'"
          ).get(i.guildId, i.user.id);
          
          if (existing) {
            const existingChannel = await i.guild.channels
              .fetch(existing.channel_id)
              .catch(() => null);
          
            // القناة محذوفة، لذلك نحدّث حالة التذكرة القديمة
            db.prepare(
              "UPDATE tickets SET status='closed', closed_at=CURRENT_TIMESTAMP WHERE channel_id=?"
            ).run(existing.channel_id);
          }
  
      if (existing) {
        return i.reply({
          content: `لديك تذكرة مفتوحة بالفعل: <#${existing.channel_id}>`,
          flags: MessageFlags.Ephemeral,
        });
      }
  
      const perms = [
        {
          id: i.guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: i.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        },
      ];
  
      if (config.roles.ticketStaff) {
        perms.push({
          id: config.roles.ticketStaff,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        });
      }
  
      const channel = await i.guild.channels.create({
        name: `ticket-${i.user.username}`
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '')
          .slice(0, 90),
        type: ChannelType.GuildText,
        parent: config.channels.ticketsCategory || undefined,
        permissionOverwrites: perms,
      });
  
      db.prepare(
        'INSERT INTO tickets(guild_id,channel_id,opener_id) VALUES(?,?,?)'
      ).run(i.guildId, channel.id, i.user.id);
  
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('ticket:claim')
          .setLabel('<:vl_user:1581332159837372456> استلام التذكرة')
          .setStyle(ButtonStyle.Secondary),
  
        new ButtonBuilder()
          .setCustomId('ticket:rename')
          .setLabel('<:vl_arrow:1581332041352351835> تغيير اسم الروم')
          .setStyle(ButtonStyle.Secondary),
  
        new ButtonBuilder()
          .setCustomId('ticket:close')
          .setLabel('<:emoji_43:1581918059805933742> إغلاق التذكرة')
          .setStyle(ButtonStyle.Secondary)
      );
  
      await channel.send({
        content: `${i.user}${config.roles.ticketStaff ? ` <@&${config.roles.ticketStaff}>` : ''}`,
        embeds: [
          makeEmbed(
            'مرحبًا بك في الدعم الفني',
            'اكتب تفاصيل طلبك وسيقوم أحد أعضاء الفريق بمساعدتك.'
          ),
        ],
        components: [row],
      });
  
      return i.editReply({
        content: `<:emoji_39:1581917777814626334> تم إنشاء تذكرتك: ${channel}`,
      });
    }
  
    const ticket = db.prepare(
      "SELECT * FROM tickets WHERE channel_id=? AND status='open'"
    ).get(i.channelId);
  
    if (!ticket) {
      return i.reply({
        content: 'هذه التذكرة غير مسجلة أو مغلقة.',
        flags: MessageFlags.Ephemeral,
      });
    }
  
    const staff =
      i.memberPermissions.has(PermissionFlagsBits.ManageChannels) ||
      (
        config.roles.ticketStaff &&
        i.member.roles.cache.has(config.roles.ticketStaff)
      );
  
    if (i.customId === 'ticket:rename') {
      if (!staff) {
        return i.reply({
          content: 'تغيير اسم التذكرة متاح لفريق الدعم فقط.',
          flags: MessageFlags.Ephemeral,
        });
      }
  
      const modal = new ModalBuilder()
        .setCustomId('ticket:rename_modal')
        .setTitle('تغيير اسم التذكرة');
  
      const nameInput = new TextInputBuilder()
        .setCustomId('new_ticket_name')
        .setLabel('اسم الروم الجديد')
        .setPlaceholder('اكتب الاسم الجديد')
        .setStyle(TextInputStyle.Short)
        .setMinLength(1)
        .setMaxLength(90)
        .setRequired(true);
  
      modal.addComponents(
        new ActionRowBuilder().addComponents(nameInput)
      );
  
      return i.showModal(modal);
    }
  
    if (i.customId === 'ticket:claim') {
      if (!staff) {
        return i.reply({
          content: 'هذا الإجراء لفريق الدعم فقط.',
          flags: MessageFlags.Ephemeral,
        });
      }
  
      db.prepare(
        'UPDATE tickets SET claimed_by=? WHERE channel_id=?'
      ).run(i.user.id, i.channelId);
  
      return i.reply({
        content: `<:vl_user:1581332159837372456> تم استلام التذكرة بواسطة ${i.user}`,
        allowedMentions: { users: [i.user.id] },
      });
    }
  
    if (i.customId === 'ticket:close') {
      if (i.user.id !== ticket.opener_id && !staff) {
        return i.reply({
          content: '<:emoji_43:1581918059805933742>لا يمكنك إغلاق هذه التذكرة.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const transcript = await createTranscript(i.channel);

await logToGuild(
  i.guild,
  '<:vl_chat:1581332182750732498>محادثة تذكرة مغلقة',
  `صاحب التذكرة: <@${ticket.opener_id}>\nأغلقها: ${i.user}\nالقناة: ${i.channel.name}`,
  transcript
);
  
      db.prepare(
        "UPDATE tickets SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE channel_id=?"
      ).run(i.channelId);

      await i.reply({
        content: `<:vl_user:1581332159837372456> تم إغلاق التذكرة بواسطة ${i.user}\nسيتم حذف القناة بعد 10 ثوانٍ.`,
        allowedMentions: { users: [i.user.id] },
      });
  
      setTimeout(
        () => i.channel.delete('<:emoji_39:1581917777814626334> تم إغلاق التذكرة').catch(() => {}),
        10000
      );
    }
  }
  
  export async function handleModal(i) {
    if (i.customId !== 'ticket:rename_modal') return;
  
    const ticket = db.prepare(
      "SELECT * FROM tickets WHERE channel_id=? AND status='open'"
    ).get(i.channelId);
  
    if (!ticket) {
      return i.reply({
        content: 'هذه التذكرة غير مسجلة أو مغلقة.',
        flags: MessageFlags.Ephemeral,
      });
    }
  
    const staff =
      i.memberPermissions.has(PermissionFlagsBits.ManageChannels) ||
      (
        config.roles.ticketStaff &&
        i.member.roles.cache.has(config.roles.ticketStaff)
      );
  
    if (!staff) {
      return i.reply({
        content: '<:emoji_43:1581918059805933742> تغيير اسم التذكرة متاح لفريق الدعم فقط.',
        flags: MessageFlags.Ephemeral,
      });
    }
  
    const newName = i.fields
      .getTextInputValue('new_ticket_name')
      .trim()
      .replace(/\s+/g, '-');
  
    if (!newName) {
      return i.reply({
        content: '<:emoji_34:1581917583429341244> يرجى إدخال اسم صالح.',
        flags: MessageFlags.Ephemeral,
      });
    }
  
    await i.channel.setName(newName.slice(0, 90));
  
    return i.reply({
        content: `<:vl_user:1581332159837372456> تم تغيير اسم التذكرة بواسطة ${i.user} إلى: **${newName}**`,
        allowedMentions: { users: [i.user.id] },
      });
  }
  