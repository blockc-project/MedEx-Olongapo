/**
 * Auto-escalation of pharmacy problem reports.
 *
 * A report about a pharmacy goes to that pharmacy first. If the pharmacy has not
 * acknowledged or responded within STORE_RESPONSE_DEADLINE_HOURS, the report is
 * moved to Customer Service automatically, and CS, the pharmacy and the customer
 * are notified.
 */
import type { RowDataPacket } from 'mysql2/promise';
import { queryRows, withTransaction } from './mysqlDb.ts';
import { emitRealtimeSync } from './realtimeBus.ts';
import { STORE_RESPONSE_DEADLINE_HOURS } from '../src/utils/medexRules.ts';

const SYSTEM_ACTOR_NAME = 'MedEx System (auto-escalation)';

interface OverdueReportRow extends RowDataPacket {
  report_id: number;
  reference_code: string;
  user_id: number;
  merchant_id: number;
  shop_name: string | null;
}

export async function runReportAutoEscalation(): Promise<number> {
  const overdue = await queryRows<OverdueReportRow>(
    `SELECT pr.report_id, pr.reference_code, pr.user_id, pr.merchant_id, mp.shop_name
     FROM problem_reports pr
     LEFT JOIN merchant_profiles mp ON mp.merchant_id = pr.merchant_id
     WHERE pr.merchant_id IS NOT NULL
       AND pr.status = 'open'
       AND pr.store_responded_at IS NULL
       AND pr.created_at < DATE_SUB(NOW(), INTERVAL ? HOUR)`,
    [STORE_RESPONSE_DEADLINE_HOURS]
  );
  if (overdue.length === 0) return 0;

  // History rows need a real user id; attribute system actions to the first admin.
  const admins = await queryRows<RowDataPacket & { user_id: number }>(
    `SELECT user_id FROM users WHERE role = 'admin' ORDER BY user_id ASC LIMIT 1`
  );
  const systemActorId = admins[0]?.user_id;
  if (!systemActorId) return 0;

  const reason = `Pharmacy did not respond within ${STORE_RESPONSE_DEADLINE_HOURS} hours.`;
  let escalated = 0;
  for (const report of overdue) {
    await withTransaction(async (conn) => {
      // Re-check inside the transaction so a store reply that just arrived wins.
      const [res] = await conn.execute(
        `UPDATE problem_reports
         SET status = 'escalated', escalated_at = NOW(), escalated_reason = ?, updated_at = NOW()
         WHERE report_id = ? AND status = 'open' AND store_responded_at IS NULL`,
        [`Auto-escalated: ${reason}`, report.report_id]
      );
      if ((res as { affectedRows?: number }).affectedRows !== 1) return;
      escalated += 1;

      await conn.execute(
        `INSERT INTO problem_report_status_history (report_id, status, changed_by_id, changed_by_name, changed_by_role, note, created_at)
         VALUES (?, 'escalated', ?, ?, 'admin', ?, NOW())`,
        [report.report_id, systemActorId, SYSTEM_ACTOR_NAME, `Moved to Customer Service automatically. ${reason}`]
      );

      const store = report.shop_name || 'The pharmacy';
      await conn.execute(
        `INSERT INTO notifications (user_id, title, message, notification_type, is_read, created_at)
         SELECT user_id, ?, ?, 'Feedback', 0, NOW()
         FROM users WHERE role IN ('customer_service', 'admin') AND status = 'approved'`,
        [
          `Auto-escalated ticket ${report.reference_code}`,
          `${store} did not respond within ${STORE_RESPONSE_DEADLINE_HOURS} hours. Please take over ${report.reference_code}.`,
        ]
      );
      await conn.execute(
        `INSERT INTO notifications (user_id, title, message, notification_type, is_read, created_at)
         VALUES (?, ?, ?, 'Feedback', 0, NOW()), (?, ?, ?, 'Feedback', 0, NOW())`,
        [
          report.merchant_id,
          `Ticket ${report.reference_code} moved to Customer Service`,
          `No response was received within ${STORE_RESPONSE_DEADLINE_HOURS} hours, so Customer Service is now handling this ticket.`,
          report.user_id,
          `Your report ${report.reference_code} was escalated`,
          `Customer Service is now handling your report because the pharmacy did not respond within ${STORE_RESPONSE_DEADLINE_HOURS} hours.`,
        ]
      );
    });
  }
  if (escalated > 0) emitRealtimeSync('full');
  return escalated;
}

let timer: NodeJS.Timeout | null = null;

/** Runs once now, then every `intervalMs` (default 15 minutes). */
export function startReportAutoEscalationJob(intervalMs = 15 * 60 * 1000): void {
  if (timer) return;
  const tick = async () => {
    try {
      const count = await runReportAutoEscalation();
      if (count > 0) {
        console.log(`[MedEx Server] Auto-escalated ${count} overdue pharmacy report(s) to Customer Service.`);
      }
    } catch (err) {
      console.error('[MedEx Server] Report auto-escalation failed:', err);
    }
  };
  void tick();
  timer = setInterval(tick, intervalMs);
  timer.unref?.();
}
