import { defineScheduled } from 'void';
import { sendEmail } from 'void/email';
import { logger } from 'void/log';
import { EMAIL_FROM } from '../src/email-sender';
import { buildDigest, listMemberships, loadActivity } from '../src/lib/digest';

// 07:00 UTC every day.
export const cron = '0 7 * * *';

export default defineScheduled(async (controller) => {
  const now = new Date(controller.scheduledTime);
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const activity = await loadActivity(since);

  const byMember = new Map<string, { name: string; email: string; boards: string[] }>();
  for (const m of await listMemberships()) {
    const entry = byMember.get(m.email) ?? { name: m.name, email: m.email, boards: [] };
    entry.boards.push(m.boardId);
    byMember.set(m.email, entry);
  }

  let sent = 0;
  for (const member of byMember.values()) {
    const digest = buildDigest(member, member.boards.map((id) => activity.get(id)!).filter(Boolean), now);
    if (!digest) continue;
    // In development this lands in Void's local inbox (/__void/inbox), not a real
    // mailbox. `from` is explicit: config.email.from isn't applied in unit tests.
    const result = await sendEmail({ from: EMAIL_FROM, to: digest.to, subject: digest.subject, text: digest.text });
    if (result.ok) sent++;
    else logger.error('digest.failed', { to: digest.to, result: JSON.stringify(result) });
  }
  logger.info('digest.done', { members: byMember.size, sent, since: since.toISOString() });
});
