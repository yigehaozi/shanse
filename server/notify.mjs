import { createHmac, randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { signCircleNotifyUnsubToken, signSubscriberToken, signUnsubscribeToken } from './auth.mjs';
import { getSecretSetting, getSiteSettings } from './settings.mjs';

const RETRY_DELAYS_MS = [30_000, 120_000, 600_000, 1_800_000];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatEmailHtml({ siteTitle = '山色', title, badge, intro, excerpt, ctaLabel, ctaUrl, footerHtml = '' }) {
  return `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#F0F0EA;color:#101010;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:0 auto;background:#FCFCFA;border:2px solid #101010;">
    <tr>
      <td style="padding:18px 24px;border-bottom:1px solid #D8D8D0;background:#101010;color:#FCFCFA;font-family:ui-monospace,Menlo,monospace;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;">
        <span style="display:inline-block;width:8px;height:8px;background:#FF4D00;margin-right:10px;vertical-align:middle;"></span>${escapeHtml(siteTitle || '山色')} // ${escapeHtml(badge)}
      </td>
    </tr>
    <tr>
      <td style="padding:26px 24px;">
        <h1 style="margin:0 0 12px;font-size:20px;line-height:1.35;color:#101010;">${escapeHtml(title)}</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#33332E;">${escapeHtml(intro)}</p>
        <div style="margin:0 0 22px;padding:14px 16px;background:#F0F0EA;border-left:3px solid #FF4D00;font-size:14px;line-height:1.65;color:#101010;white-space:pre-wrap;">${escapeHtml(excerpt)}</div>
        ${ctaUrl ? `<a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:10px 18px;background:#FF4D00;color:#101010;border:1.5px solid #101010;font-family:ui-monospace,Menlo,monospace;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;">${escapeHtml(ctaLabel)}</a>` : ''}
      </td>
    </tr>
    ${footerHtml ? `<tr><td style="padding:14px 24px;border-top:1px solid #D8D8D0;font-size:12px;color:#71716A;">${footerHtml}</td></tr>` : ''}
  </table>
</body>
</html>`;
}

export function createNotificationService({ db, siteUrl, encryptionSecret, mailTransport = null, fetchImpl = null }) {
  const baseUrl = String(siteUrl || 'https://example.com').replace(/\/+$/, '');
  const buildEmailHtml = (opts) =>
    formatEmailHtml({
      siteTitle: getSiteSettings(db).siteTitle || '山色',
      ...opts,
    });
  let timer = null;
  let processing = false;

  function enqueue({ channel, eventType, recipient, subject = '', payload }) {
    const id = randomUUID();
    const now = Date.now();
    db.prepare(
      `INSERT INTO notification_jobs (
        id, channel, event_type, recipient, subject, payload_json, status,
        attempts, max_attempts, last_error, next_retry_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'queued', 0, 4, '', ?, ?)`,
    ).run(id, channel, eventType, recipient, subject, JSON.stringify(payload), now, new Date(now).toISOString());
    queueMicrotask(() => {
      void processDueJobs();
    });
    return id;
  }

  function createTransporter(smtp, password) {
    if (mailTransport) return mailTransport;
    const host = String(smtp.host || '').trim();
    const user = String(smtp.user || '').trim();
    const isGmail = /(?:^|\.)(?:gmail|googlemail)\.com$/i.test(host);
    const normalizedPass = isGmail ? String(password || '').replace(/\s+/g, '') : String(password || '');
    return nodemailer.createTransport({
      host,
      port: Number(smtp.port || 465),
      secure: Boolean(smtp.secure),
      auth: user ? { user, pass: normalizedPass } : undefined,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
    });
  }

  async function deliverEmail({ to, subject, text, html }) {
    const settings = getSiteSettings(db);
    const smtp = settings.smtp;
    if (!mailTransport && (!smtp.enabled || !smtp.host)) {
      throw new Error('SMTP is not enabled or host is missing.');
    }
    const password = getSecretSetting(db, 'smtpPassword', encryptionSecret);
    const transporter = createTransporter(smtp, password);
    const fromEmail = smtp.fromEmail || smtp.user || 'no-reply@example.com';
    const fromName = smtp.fromName || settings.siteTitle || '山色';
    await transporter.sendMail({
      from: `"${fromName.replace(/"/g, '')}" <${fromEmail}>`,
      to,
      subject,
      text,
      html,
    });
  }

  async function deliverWebhook({ eventType, title, summary, link, meta = {} }) {
    const settings = getSiteSettings(db);
    const wh = settings.webhook;
    const url = getSecretSetting(db, 'webhookUrl', encryptionSecret);
    if (!wh.enabled || !url) throw new Error('Webhook is not enabled or URL is missing.');
    const secret = getSecretSetting(db, 'webhookSecret', encryptionSecret);

    let bodyObj;
    const headers = { 'Content-Type': 'application/json; charset=utf-8' };

    if (wh.preset === 'telegram') {
      bodyObj = {
        chat_id: wh.telegramChatId || undefined,
        text: `${title}\n\n${summary}${link ? `\n\n${link}` : ''}`,
        disable_web_page_preview: true,
      };
    } else if (wh.preset === 'feishu') {
      bodyObj = {
        msg_type: 'text',
        content: { text: `${title}\n${summary}${link ? `\n${link}` : ''}` },
      };
    } else if (wh.preset === 'wecom') {
      bodyObj = {
        msgtype: 'text',
        text: { content: `${title}\n${summary}${link ? `\n${link}` : ''}` },
      };
    } else {
      bodyObj = {
        event: eventType,
        site: baseUrl,
        title,
        summary,
        link,
        meta,
        timestamp: new Date().toISOString(),
      };
    }

    const rawBody = JSON.stringify(bodyObj);
    if (secret) {
      headers['X-WWWSS-Signature'] = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
    }

    const doFetch = fetchImpl || globalThis.fetch;
    const response = await doFetch(url, {
      method: 'POST',
      headers,
      body: rawBody,
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
    if (!response.ok) {
      throw new Error(`Webhook responded with HTTP ${response.status}`);
    }
  }

  async function processDueJobs() {
    if (processing) return;
    processing = true;
    try {
      const due = db
        .prepare(
          `SELECT * FROM notification_jobs
           WHERE status = 'queued' AND next_retry_at <= ?
           ORDER BY created_at ASC LIMIT 10`,
        )
        .all(Date.now());

      for (const job of due) {
        db.prepare("UPDATE notification_jobs SET status = 'sending', attempts = attempts + 1 WHERE id = ?").run(
          job.id,
        );
        try {
          const payload = JSON.parse(job.payload_json);
          if (job.channel === 'email') {
            await deliverEmail({
              to: job.recipient,
              subject: job.subject,
              text: payload.text,
              html: payload.html,
            });
          } else {
            await deliverWebhook(payload);
          }
          db.prepare(
            "UPDATE notification_jobs SET status = 'sent', last_error = '', sent_at = ? WHERE id = ?",
          ).run(new Date().toISOString(), job.id);
        } catch (error) {
          const attempts = job.attempts + 1;
          const errMsg = String(error?.message || error || 'delivery_failed').slice(0, 500);
          if (attempts >= job.max_attempts) {
            db.prepare("UPDATE notification_jobs SET status = 'failed', last_error = ? WHERE id = ?").run(
              errMsg,
              job.id,
            );
          } else {
            const delay = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)];
            db.prepare(
              "UPDATE notification_jobs SET status = 'queued', last_error = ?, next_retry_at = ? WHERE id = ?",
            ).run(errMsg, Date.now() + delay, job.id);
          }
        }
      }
    } finally {
      processing = false;
    }
  }

  function notifyNewComment({ post, comment, parentComment = null }) {
    const settings = getSiteSettings(db);
    const postUrl = `${baseUrl}/posts/${encodeURIComponent(post.slug)}#comment-${comment.id}`;
    const adminUrl = `${baseUrl}/admin/#comments`;

    // 1. Notify admin (unless this is an admin reply itself)
    if (!comment.is_admin_reply) {
      if (settings.smtp.enabled && settings.smtp.notifyOnComment && settings.smtp.notifyAdminEmail) {
        const subject = `[${settings.siteTitle}] 新文章评论 · ${post.title}`;
        const intro = `${comment.name} 在文章《${post.title}》发表了新评论（状态：${comment.status}）：`;
        enqueue({
          channel: 'email',
          eventType: 'comment.created',
          recipient: settings.smtp.notifyAdminEmail,
          subject,
          payload: {
            text: `${intro}\n\n${comment.body}\n\n前往后台：${adminUrl}`,
            html: buildEmailHtml({
              badge: 'COMMENT ALERT',
              title: `《${post.title}》收到新评论`,
              intro,
              excerpt: comment.body,
              ctaLabel: '前往后台审核 / 回复',
              ctaUrl: adminUrl,
            }),
          },
        });
      }

      if (settings.webhook.enabled && settings.webhook.notifyOnComment) {
        enqueue({
          channel: 'webhook',
          eventType: 'comment.created',
          recipient: settings.webhook.preset || 'generic',
          subject: post.title,
          payload: {
            eventType: 'comment.created',
            title: `[${settings.siteTitle}] 新评论 · ${post.title}`,
            summary: `${comment.name} (${comment.status}): ${comment.body.slice(0, 280)}`,
            link: adminUrl,
            meta: { postSlug: post.slug, commentId: comment.id, status: comment.status },
          },
        });
      }
    }

    // 2. Notify original commenter if published reply & opted in & not unsubscribed
    if (
      comment.status === 'published' &&
      parentComment &&
      parentComment.email &&
      parentComment.notify_replies &&
      !parentComment.unsubscribed &&
      parentComment.email.toLowerCase() !== (comment.email || '').toLowerCase() &&
      settings.smtp.enabled &&
      settings.smtp.notifyVisitorReply
    ) {
      const token = signUnsubscribeToken(parentComment.id, encryptionSecret);
      const unsubUrl = `${baseUrl}/unsubscribe?token=${encodeURIComponent(token)}`;
      const subject = `[${settings.siteTitle}] ${comment.name} 回复了你在《${post.title}》的评论`;
      const intro = `${comment.name}${comment.is_admin_reply ? '（站长/编辑）' : ''} 回复了你的评论：`;
      enqueue({
        channel: 'email',
        eventType: 'comment.reply',
        recipient: parentComment.email,
        subject,
        payload: {
          text: `${intro}\n\n${comment.body}\n\n查看对话：${postUrl}\n退订回复提醒：${unsubUrl}`,
          html: buildEmailHtml({
            badge: 'REPLY NOTIFICATION',
            title: `有人回复了你的评论`,
            intro,
            excerpt: comment.body,
            ctaLabel: '查看文章评论',
            ctaUrl: postUrl,
            footerHtml: `如不再接收此条评论的回复提醒，可点击 <a href="${escapeHtml(unsubUrl)}" style="color:#101010;">一键退订</a>。`,
          }),
        },
      });
    }
  }

  function notifyNewGuestbook({ message }) {
    const settings = getSiteSettings(db);
    const adminUrl = `${baseUrl}/admin/#guestbook`;

    if (settings.smtp.enabled && settings.smtp.notifyOnGuestbook && settings.smtp.notifyAdminEmail) {
      const subject = `[${settings.siteTitle}] 收到新的访客留言 · ${message.name}`;
      const intro = `${message.name} 在访客留言墙留下了新足迹（状态：${message.status}）：`;
      enqueue({
        channel: 'email',
        eventType: 'guestbook.created',
        recipient: settings.smtp.notifyAdminEmail,
        subject,
        payload: {
          text: `${intro}\n\n${message.body}\n\n前往后台：${adminUrl}`,
          html: buildEmailHtml({
            badge: 'GUESTBOOK TRACE',
            title: `访客留言墙新记录`,
            intro,
            excerpt: message.body,
            ctaLabel: '前往后台审核',
            ctaUrl: adminUrl,
          }),
        },
      });
    }

    if (settings.webhook.enabled && settings.webhook.notifyOnGuestbook) {
      enqueue({
        channel: 'webhook',
        eventType: 'guestbook.created',
        recipient: settings.webhook.preset || 'generic',
        subject: message.name,
        payload: {
          eventType: 'guestbook.created',
          title: `[${settings.siteTitle}] 新访客留言`,
          summary: `${message.name} (${message.status}): ${message.body.slice(0, 280)}`,
          link: adminUrl,
          meta: { messageId: message.id, status: message.status },
        },
      });
    }
  }

  function notifyNewFriendLink({ link }) {
    const settings = getSiteSettings(db);
    const adminUrl = `${baseUrl}/admin/#links`;

    if (settings.smtp.enabled && settings.smtp.notifyAdminEmail) {
      const subject = `[${settings.siteTitle}] 收到新的友链申请 · ${link.name}`;
      const intro = `${link.name}（${link.url}）提交了友情链接申请，等待审核：`;
      const excerpt = [
        `站点：${link.name}`,
        `地址：${link.url}`,
        link.category ? `分类：${link.category}` : '',
        link.description ? `简介：${link.description}` : '',
        link.note ? `附言：${link.note}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      enqueue({
        channel: 'email',
        eventType: 'friend_link.applied',
        recipient: settings.smtp.notifyAdminEmail,
        subject,
        payload: {
          text: `${intro}\n\n${excerpt}\n\n前往后台审核：${adminUrl}`,
          html: buildEmailHtml({
            badge: 'FRIEND LINK',
            title: `新的友情链接申请`,
            intro,
            excerpt,
            ctaLabel: '前往后台审核',
            ctaUrl: adminUrl,
          }),
        },
      });
    }

    if (settings.webhook.enabled) {
      enqueue({
        channel: 'webhook',
        eventType: 'friend_link.applied',
        recipient: settings.webhook.preset || 'generic',
        subject: link.name,
        payload: {
          eventType: 'friend_link.applied',
          title: `[${settings.siteTitle}] 新友链申请 · ${link.name}`,
          summary: `${link.url} — ${(link.description || '').slice(0, 220)}`,
          link: adminUrl,
          meta: { linkId: link.id, url: link.url, category: link.category },
        },
      });
    }
  }

  function notifyDomainInquiry({ inquiry }) {
    const settings = getSiteSettings(db);
    const adminUrl = `${baseUrl}/admin/#domains`;
    const excerpt = [
      `藏品域名：${inquiry.domain_name}`,
      `联系人：${inquiry.buyer_name} (${inquiry.buyer_email})`,
      inquiry.budget ? `预算 / 意向：${inquiry.budget}` : '',
      `说明：${inquiry.message}`,
    ]
      .filter(Boolean)
      .join('\n');

    if (settings.smtp.enabled && settings.smtp.notifyAdminEmail) {
      const subject = `[${settings.siteTitle}] 收到域名藏品询价 · ${inquiry.domain_name}`;
      const intro = `${inquiry.buyer_name} 对您的域名藏品 ${inquiry.domain_name} 发起了合作 / 询价意向：`;
      enqueue({
        channel: 'email',
        eventType: 'domain.inquiry',
        recipient: settings.smtp.notifyAdminEmail,
        subject,
        payload: {
          text: `${intro}\n\n${excerpt}\n\n前往后台处理：${adminUrl}`,
          html: buildEmailHtml({
            badge: 'DOMAIN INQUIRY',
            title: `域名藏品询价 · ${inquiry.domain_name}`,
            intro,
            excerpt,
            ctaLabel: '前往后台查看',
            ctaUrl: adminUrl,
          }),
        },
      });
    }

    if (settings.webhook.enabled) {
      enqueue({
        channel: 'webhook',
        eventType: 'domain.inquiry',
        recipient: settings.webhook.preset || 'generic',
        subject: inquiry.domain_name,
        payload: {
          eventType: 'domain.inquiry',
          title: `[${settings.siteTitle}] 域名询价 · ${inquiry.domain_name}`,
          summary: `${inquiry.buyer_name} (${inquiry.buyer_email})${inquiry.budget ? ` [${inquiry.budget}]` : ''}: ${inquiry.message.slice(0, 220)}`,
          link: adminUrl,
          meta: { inquiryId: inquiry.id, domain: inquiry.domain_name },
        },
      });
    }
  }

  function sendSubscriberConfirmEmail({ subscriber }) {
    const settings = getSiteSettings(db);
    const token = signSubscriberToken(subscriber.id, 'confirm', encryptionSecret);
    const confirmUrl = `${baseUrl}/unsubscribe?sub_confirm=${encodeURIComponent(token)}`;
    const subject = `[${settings.siteTitle}] 请确认您的新文章邮件订阅`;
    const intro = `感谢订阅 ${settings.siteTitle}！请点击下方按钮确认这是您本人的邮箱（确认后将在新文章发布时收到推送，随时可一键退订）：`;
    enqueue({
      channel: 'email',
      eventType: 'newsletter.confirm',
      recipient: subscriber.email,
      subject,
      payload: {
        text: `${intro}\n\n确认订阅链接：${confirmUrl}\n\n若非本人操作，忽略此邮件即可。`,
        html: buildEmailHtml({
          badge: 'CONFIRM SUBSCRIPTION',
          title: `确认订阅 ${settings.siteTitle}`,
          intro,
          excerpt: `订阅邮箱：${subscriber.email}\n站点坐标：${baseUrl}`,
          ctaLabel: '确认订阅新文章 →',
          ctaUrl: confirmUrl,
          footerHtml: '若非您本人发起的订阅请求，直接忽略本邮件即可，不会产生任何后续打扰。',
        }),
      },
    });
  }

  function broadcastPostNewsletter({ post, subscribers }) {
    const settings = getSiteSettings(db);
    const postUrl = `${baseUrl}/posts/${encodeURIComponent(post.slug)}`;
    const subject = `[${settings.siteTitle}] 新文发布：《${post.title}》`;
    const intro = `${settings.defaultAuthorName || '站长'} 刚刚在 ${settings.siteTitle} 发布了新文章：`;
    let queued = 0;
    for (const sub of subscribers) {
      const unsubTok = signSubscriberToken(sub.id, 'unsub', encryptionSecret);
      const unsubUrl = `${baseUrl}/unsubscribe?sub_unsub=${encodeURIComponent(unsubTok)}`;
      enqueue({
        channel: 'email',
        eventType: 'newsletter.post',
        recipient: sub.email,
        subject,
        payload: {
          text: `${intro}\n\n《${post.title}》\n\n${post.excerpt || ''}\n\n阅读全文：${postUrl}\n一键退订：${unsubUrl}`,
          html: buildEmailHtml({
            badge: 'NEW MONOGRAPH',
            title: post.title,
            intro,
            excerpt: post.excerpt || post.title,
            ctaLabel: '阅读完整文章 →',
            ctaUrl: postUrl,
            footerHtml: `您收到此邮件是因为订阅了 ${escapeHtml(settings.siteTitle)} 更新。如需退订，请点击 <a href="${escapeHtml(unsubUrl)}" style="color:#101010;">一键退订</a>。`,
          }),
        },
      });
      queued += 1;
    }
    return queued;
  }

  function enqueueWeeklyDigestBatch({ compiled, subscribers }) {
    const settings = getSiteSettings(db);
    if (!settings.smtp.enabled && !mailTransport) return 0;
    let queued = 0;
    for (const sub of subscribers) {
      if (!sub?.email) continue;
      const unsubTok = signSubscriberToken(sub.id, 'unsub', encryptionSecret);
      const unsubUrl = `${baseUrl}/unsubscribe?sub_unsub=${encodeURIComponent(unsubTok)}`;
      const html = String(compiled.htmlTemplate || '').replaceAll('{{UNSUB_URL}}', escapeHtml(unsubUrl));
      const text = String(compiled.textTemplate || '').replaceAll('{{UNSUB_URL}}', unsubUrl);
      enqueue({
        channel: 'email',
        eventType: 'newsletter.weekly_digest',
        recipient: sub.email,
        subject: compiled.subject,
        payload: {
          to: sub.email,
          subject: compiled.subject,
          text,
          html,
        },
      });
      queued += 1;
    }
    return queued;
  }

  async function sendWeeklyDigestTestEmail({ toEmail, compiled }) {
    const previewUnsub = `${baseUrl}/unsubscribe?preview=1`;
    const html = String(compiled.htmlTemplate || '').replaceAll('{{UNSUB_URL}}', escapeHtml(previewUnsub));
    const text = String(compiled.textTemplate || '').replaceAll('{{UNSUB_URL}}', previewUnsub);
    await deliverEmail({
      to: toEmail,
      subject: `[预览测试] ${compiled.subject}`,
      text,
      html,
    });
  }

  function sendAuthEmail({ to, purpose, username, token }) {
    const settings = getSiteSettings(db);
    if (!settings.smtp.enabled || !to) return false;
    const enc = encodeURIComponent(token);
    if (purpose === 'verify_email') {
      const verifyUrl = `${baseUrl}/verify-email?token=${enc}`;
      enqueue({
        channel: 'email',
        eventType: 'auth.verify_email',
        recipient: to,
        subject: `[${settings.siteTitle}] 验证您的社区账号邮箱`,
        payload: {
          to,
          subject: `[${settings.siteTitle}] 验证您的社区账号邮箱`,
          text: `您好 @${username}，请在 24 小时内打开以下链接完成邮箱验证：\n${verifyUrl}`,
          html: buildEmailHtml({
            badge: 'EMAIL VERIFY',
            title: '请确认您的社区账号邮箱',
            intro: `您好 @${username}，您正在激活 ${settings.siteTitle} 社区账号。点击下方按钮即可完成验证（链接 24 小时内有效）。`,
            excerpt: `用户名：@${username}\n如非本人操作，可忽略此邮件。`,
            ctaLabel: '确认验证邮箱',
            ctaUrl: verifyUrl,
          }),
        },
      });
      return true;
    }
    if (purpose === 'reset_password') {
      const resetUrl = `${baseUrl}/reset-password?token=${enc}`;
      enqueue({
        channel: 'email',
        eventType: 'auth.reset_password',
        recipient: to,
        subject: `[${settings.siteTitle}] 重置账号登录密码`,
        payload: {
          to,
          subject: `[${settings.siteTitle}] 重置账号登录密码`,
          text: `您好 @${username}，请在 1 小时内打开以下链接重置密码：\n${resetUrl}`,
          html: buildEmailHtml({
            badge: 'PASSWORD RESET',
            title: '重置您的社区登录密码',
            intro: `您好 @${username}，我们收到了密码重置请求。链接 1 小时内有效且仅可使用一次。`,
            excerpt: `如非本人发起，请立即忽略此邮件；您的现有密码不会被更改。`,
            ctaLabel: '前往重置密码',
            ctaUrl: resetUrl,
          }),
        },
      });
      return true;
    }
    if (purpose === 'change_email') {
      const confirmUrl = `${baseUrl}/verify-email?mode=change&token=${enc}`;
      enqueue({
        channel: 'email',
        eventType: 'auth.change_email',
        recipient: to,
        subject: `[${settings.siteTitle}] 确认绑定新邮箱`,
        payload: {
          to,
          subject: `[${settings.siteTitle}] 确认绑定新邮箱`,
          text: `您好 @${username}，请在 24 小时内打开以下链接确认将账号邮箱更换为 ${to}：\n${confirmUrl}`,
          html: buildEmailHtml({
            badge: 'EMAIL CHANGE',
            title: '确认更换绑定邮箱',
            intro: `您好 @${username}，您正在将社区账号邮箱变更为 ${to}（链接 24 小时内有效）。`,
            excerpt: `确认前原邮箱仍保持生效；如非本人操作请忽略。`,
            ctaLabel: '确认更换邮箱',
            ctaUrl: confirmUrl,
          }),
        },
      });
      return true;
    }
    return false;
  }

  function sendCircleNotificationEmail({ recipient, title, excerpt, linkUrl }) {
    const settings = getSiteSettings(db);
    if (!settings.smtp.enabled || !recipient?.email || !recipient?.email_verified_at) return false;
    const unsubToken = signCircleNotifyUnsubToken(recipient.id, encryptionSecret);
    const unsubUrl = `${baseUrl}/unsubscribe?circle_token=${encodeURIComponent(unsubToken)}`;
    const fullLink = linkUrl.startsWith('http') ? linkUrl : `${baseUrl}${linkUrl.startsWith('/') ? '' : '/'}${linkUrl}`;
    enqueue({
      channel: 'email',
      eventType: 'circle.notification',
      recipient: recipient.email,
      subject: `[${settings.siteTitle}] ${title}`,
      payload: {
        to: recipient.email,
        subject: `[${settings.siteTitle}] ${title}`,
        text: `${title}\n\n${excerpt || ''}\n\n查看详情：${fullLink}\n\n退订社区邮件提醒：${unsubUrl}`,
        html: buildEmailHtml({
          badge: 'CIRCLE NOTICE',
          title,
          intro: `您好 @${recipient.username}，您在 ${settings.siteTitle} 社区论坛收到一条新提醒：`,
          excerpt: excerpt || title,
          ctaLabel: '查看详情',
          ctaUrl: fullLink,
          footerHtml: `如需关闭社区邮件提醒，请点击 <a href="${escapeHtml(unsubUrl)}" style="color:#101010;">一键关闭邮件通知</a>（站内通知不受影响）。`,
        }),
      },
    });
    return true;
  }

  function sendEconomyNotificationEmail({
    recipient,
    title,
    excerpt,
    linkUrl = '/me?tab=wallet',
    amount = 0,
    balanceAfter = 0,
    currencyNameZh = '山石',
    currencySymbol = 'SS',
  }) {
    const settings = getSiteSettings(db);
    if ((!settings.smtp.enabled && !mailTransport) || !recipient?.email || !recipient?.email_verified_at) return false;
    const unsubToken = signCircleNotifyUnsubToken(recipient.id, encryptionSecret);
    const unsubUrl = `${baseUrl}/unsubscribe?circle_token=${encodeURIComponent(unsubToken)}`;
    const fullLink = linkUrl.startsWith('http') ? linkUrl : `${baseUrl}${linkUrl.startsWith('/') ? '' : '/'}${linkUrl}`;
    const walletLink = `${baseUrl}/me?tab=wallet`;
    const signStr = amount > 0 ? `+${amount}` : `${amount}`;
    const detailBlock = [
      excerpt || title,
      `本次变动：${signStr} ${currencyNameZh} (${currencySymbol})`,
      `当前余额：${balanceAfter} ${currencyNameZh}`,
    ].join('\n');
    const subject = `[${settings.siteTitle}] ${title}`;
    enqueue({
      channel: 'email',
      eventType: 'economy.event',
      recipient: recipient.email,
      subject,
      payload: {
        to: recipient.email,
        subject,
        text: `${title}\n\n${detailBlock}\n\n查看详情：${fullLink}\n我的山石账本：${walletLink}\n\n一键退订邮件通知：${unsubUrl}`,
        html: buildEmailHtml({
          badge: `${currencySymbol} LEDGER NOTICE`,
          title,
          intro: `您好 @${recipient.username}，您的 ${settings.siteTitle}「${currencyNameZh}」账户发生重要变动：`,
          excerpt: detailBlock,
          ctaLabel: `查看${currencyNameZh}账本 →`,
          ctaUrl: fullLink || walletLink,
          footerHtml: `您收到此邮件是因为开启了「高价值${escapeHtml(currencyNameZh)}变动邮件」提醒。随时可在个人中心关闭，或点击 <a href="${escapeHtml(unsubUrl)}" style="color:#101010;">一键退订邮件通知</a>。`,
        }),
      },
    });
    return true;
  }

  function sendEconomyWeeklyDigestEmail({
    recipient,
    weekLabel,
    income = 0,
    expense = 0,
    net = 0,
    txCount = 0,
    balance = 0,
    levelLabel = 'LV.1 初石',
    nextProgressText = '',
    currencyNameZh = '山石',
    currencySymbol = 'SS',
  }) {
    const settings = getSiteSettings(db);
    if ((!settings.smtp.enabled && !mailTransport) || !recipient?.email || !recipient?.email_verified_at) return false;
    const unsubToken = signCircleNotifyUnsubToken(recipient.id, encryptionSecret);
    const unsubUrl = `${baseUrl}/unsubscribe?circle_token=${encodeURIComponent(unsubToken)}`;
    const walletLink = `${baseUrl}/me?tab=wallet`;
    const netStr = net > 0 ? `+${net}` : `${net}`;
    const subject = `[${settings.siteTitle}] ${weekLabel} ${currencyNameZh}收支周报（净变动 ${netStr} ${currencySymbol}）`;
    const summaryLines = [
      `统计周期：${weekLabel}（共 ${txCount} 笔变动）`,
      `本周收入：+${income} ${currencyNameZh}`,
      `本周支出：-${expense} ${currencyNameZh}`,
      `净变动：${netStr} ${currencyNameZh}`,
      `当前可用余额：${balance} ${currencyNameZh}`,
      `当前境界：${levelLabel}${nextProgressText ? ` · ${nextProgressText}` : ''}`,
    ].join('\n');
    enqueue({
      channel: 'email',
      eventType: 'economy.weekly_digest',
      recipient: recipient.email,
      subject,
      payload: {
        to: recipient.email,
        subject,
        text: `${subject}\n\n${summaryLines}\n\n查看完整对账单：${walletLink}\n\n一键退订邮件通知：${unsubUrl}`,
        html: buildEmailHtml({
          badge: `${currencySymbol} WEEKLY DIGEST`,
          title: `${currencyNameZh}收支周报 · ${weekLabel}`,
          intro: `您好 @${recipient.username}，为您整理了过去 7 天在 ${settings.siteTitle} 的${currencyNameZh}收支账单摘要：`,
          excerpt: summaryLines,
          ctaLabel: `查看完整${currencyNameZh}账本 →`,
          ctaUrl: walletLink,
          footerHtml: `如不再需要每周账单摘要，可在个人中心关闭，或点击 <a href="${escapeHtml(unsubUrl)}" style="color:#101010;">一键退订邮件通知</a>。`,
        }),
      },
    });
    return true;
  }

  async function sendTestEmail(toEmail) {
    const settings = getSiteSettings(db);
    await deliverEmail({
      to: toEmail,
      subject: `[${settings.siteTitle}] SMTP 测试邮件`,
      text: `这是一封来自 ${settings.siteTitle} 管理后台的 SMTP 连通性测试邮件。`,
      html: buildEmailHtml({
        badge: 'SMTP TEST',
        title: 'SMTP 发信配置测试成功',
        intro: `此邮件由 ${settings.siteTitle} 后台手动触发，确认您的 SMTP 配置可以正常投递。`,
        excerpt: `发送时间：${new Date().toISOString()}\n站点地址：${baseUrl}`,
        ctaLabel: '打开管理后台',
        ctaUrl: `${baseUrl}/admin/`,
      }),
    });
  }

  async function sendTestWebhook() {
    const settings = getSiteSettings(db);
    await deliverWebhook({
      eventType: 'webhook.test',
      title: `[${settings.siteTitle}] Webhook 测试通知`,
      summary: `连通性校验成功 · ${new Date().toISOString()}`,
      link: `${baseUrl}/admin/`,
      meta: { test: true },
    });
  }

  function notifyGeoAppeal({ appeal }) {
    const settings = getSiteSettings(db);
    const adminUrl = `${baseUrl}/admin/#geo-access/appeals`;
    const catLabels = {
      false_positive: 'IP 地区误判',
      proxy_exit: '企业 / 代理出口受限',
      whitelist_request: '申请白名单放行',
      other: '其他访问问题',
    };
    const loc = [appeal.country_name || appeal.country_code, appeal.region_name, appeal.city]
      .filter(Boolean)
      .join(' · ');
    const excerpt = [
      `工单号：${appeal.ticket_no}`,
      `客户端 IP：${appeal.ip}`,
      `识别归属：${loc || '未知'} (${appeal.country_code || 'XX'})`,
      appeal.isp || appeal.asn ? `运营商 / ASN：${[appeal.asn, appeal.isp].filter(Boolean).join(' · ')}` : '',
      `问题类型：${catLabels[appeal.category] || appeal.category}`,
      appeal.email ? `联系邮箱：${appeal.email}` : '',
      `请求路径：${appeal.request_path || '/'}`,
      `说明：${appeal.message}`,
    ]
      .filter(Boolean)
      .join('\n');

    if (settings.smtp.enabled && settings.smtp.notifyAdminEmail) {
      const subject = `[${settings.siteTitle}] 收到 403 访问误判申诉 · ${appeal.ticket_no}`;
      const intro = `访客（IP ${appeal.ip}）在 403 地区拦截页提交了问题反馈 / 白名单申诉：`;
      enqueue({
        channel: 'email',
        eventType: 'geo.appeal',
        recipient: settings.smtp.notifyAdminEmail,
        subject,
        payload: {
          text: `${intro}\n\n${excerpt}\n\n前往后台审核并一键加白名单：${adminUrl}`,
          html: buildEmailHtml({
            badge: 'GEO APPEAL',
            title: `403 访问申诉 · ${appeal.ticket_no}`,
            intro,
            excerpt,
            ctaLabel: '前往后台处理',
            ctaUrl: adminUrl,
          }),
        },
      });
    }

    if (settings.webhook.enabled) {
      enqueue({
        channel: 'webhook',
        eventType: 'geo.appeal',
        recipient: settings.webhook.preset || 'generic',
        subject: appeal.ticket_no,
        payload: {
          eventType: 'geo.appeal',
          title: `[${settings.siteTitle}] 403 误判申诉 · ${appeal.ticket_no}`,
          summary: `${appeal.ip} (${loc || appeal.country_code || 'XX'}) — ${(appeal.message || '').slice(0, 220)}`,
          link: adminUrl,
          meta: {
            appealId: appeal.id,
            ticketNo: appeal.ticket_no,
            ip: appeal.ip,
            countryCode: appeal.country_code,
            category: appeal.category,
          },
        },
      });
    }
  }

  function start(intervalMs = 15_000) {
    if (timer) return;
    timer = setInterval(() => {
      void processDueJobs();
    }, intervalMs);
    timer.unref?.();
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    enqueue,
    processDueJobs,
    notifyNewComment,
    notifyNewGuestbook,
    notifyNewFriendLink,
    notifyDomainInquiry,
    notifyGeoAppeal,
    sendSubscriberConfirmEmail,
    broadcastPostNewsletter,
    enqueueWeeklyDigestBatch,
    sendWeeklyDigestTestEmail,
    sendAuthEmail,
    sendCircleNotificationEmail,
    sendEconomyNotificationEmail,
    sendEconomyWeeklyDigestEmail,
    sendTestEmail,
    sendTestWebhook,
    start,
    stop,
  };
}
