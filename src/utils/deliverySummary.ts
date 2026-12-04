/**
 * Delivery summaries for Delivery Management: Daily / Weekly / Monthly / Yearly.
 * Periods use Philippine time (UTC+8): "Today" starts at 12:00 AM Manila time,
 * weeks start on Monday, and the summary rolls over automatically at midnight.
 */
import type { Order } from '../types/medex';

export type SummaryPeriod = 'day' | 'week' | 'month' | 'year';

export const PERIOD_LABELS: Record<SummaryPeriod, { now: string; previous: string; tab: string }> = {
  day: { now: 'Today', previous: 'yesterday', tab: 'Daily' },
  week: { now: 'This week', previous: 'last week', tab: 'Weekly' },
  month: { now: 'This month', previous: 'last month', tab: 'Monthly' },
  year: { now: 'This year', previous: 'last year', tab: 'Yearly' },
};

/** Max deliveries a rider can hold at once (manual or auto-accept). */
export const MAX_ACTIVE_DELIVERIES_PER_RIDER = 3;

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Start (inclusive) and end (exclusive) of the period containing `now`, plus the previous period. */
export function getPeriodRange(
  period: SummaryPeriod,
  now: Date = new Date()
): { start: Date; end: Date; prevStart: Date; prevEnd: Date } {
  // Work in "Manila wall-clock" by shifting, then shift back.
  const m = new Date(now.getTime() + MANILA_OFFSET_MS);
  const y = m.getUTCFullYear();
  const mo = m.getUTCMonth();
  const d = m.getUTCDate();
  const toReal = (utcMs: number) => new Date(utcMs - MANILA_OFFSET_MS);

  if (period === 'day') {
    const s = Date.UTC(y, mo, d);
    return { start: toReal(s), end: toReal(s + 86400000), prevStart: toReal(s - 86400000), prevEnd: toReal(s) };
  }
  if (period === 'week') {
    const dow = (m.getUTCDay() + 6) % 7; // Monday = 0
    const s = Date.UTC(y, mo, d - dow);
    return { start: toReal(s), end: toReal(s + 7 * 86400000), prevStart: toReal(s - 7 * 86400000), prevEnd: toReal(s) };
  }
  if (period === 'month') {
    const s = Date.UTC(y, mo, 1);
    return {
      start: toReal(s),
      end: toReal(Date.UTC(y, mo + 1, 1)),
      prevStart: toReal(Date.UTC(y, mo - 1, 1)),
      prevEnd: toReal(s),
    };
  }
  const s = Date.UTC(y, 0, 1);
  return { start: toReal(s), end: toReal(Date.UTC(y + 1, 0, 1)), prevStart: toReal(Date.UTC(y - 1, 0, 1)), prevEnd: toReal(s) };
}

/** Milliseconds until the next 12:00 AM Manila time (when "Today" refreshes). */
export function msUntilNextManilaMidnight(now: Date = new Date()): number {
  return getPeriodRange('day', now).end.getTime() - now.getTime();
}

export interface DeliverySummary {
  completed: number;
  failed: number;
  cancelled: number;
  /** Average minutes from rider pickup to drop-off (null if no data). */
  avgDeliveryMinutes: number | null;
  /** Delivery fees earned by riders for completed deliveries. */
  riderFees: number;
  /** Value of medicines delivered (order totals). */
  deliveredValue: number;
  activeRiders: number;
  topRider: { riderId: number; count: number } | null;
}

const inRange = (iso: string | undefined, start: Date, end: Date) => {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= start.getTime() && t < end.getTime();
};

/** Completed deliveries are counted by the time they were delivered; others by when the order was placed. */
export function summarizeDeliveries(orders: Order[], start: Date, end: Date): DeliverySummary {
  let completed = 0, failed = 0, cancelled = 0, riderFees = 0, deliveredValue = 0;
  const minutes: number[] = [];
  const perRider = new Map<number, number>();
  for (const o of orders) {
    const d = o.delivery;
    if (o.status === 'delivered' && d && inRange(d.delivered_at || o.placed_at, start, end)) {
      completed += 1;
      riderFees += o.delivery_fee;
      deliveredValue += o.total_amount;
      if (d.rider_id) perRider.set(d.rider_id, (perRider.get(d.rider_id) || 0) + 1);
      const from = d.picked_up_at || d.assigned_at;
      if (from && d.delivered_at) {
        const mins = (new Date(d.delivered_at).getTime() - new Date(from).getTime()) / 60000;
        if (mins > 0 && mins < 24 * 60) minutes.push(mins);
      }
    } else if (o.status === 'cancelled' && inRange(o.placed_at, start, end)) {
      cancelled += 1;
    } else if (d && (d.status === 'failed' || d.status === 'not_home') && inRange(d.assigned_at || o.placed_at, start, end)) {
      failed += 1;
    }
  }
  let topRider: DeliverySummary['topRider'] = null;
  for (const [riderId, count] of perRider) if (!topRider || count > topRider.count) topRider = { riderId, count };
  return {
    completed,
    failed,
    cancelled,
    avgDeliveryMinutes: minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null,
    riderFees: Math.round(riderFees * 100) / 100,
    deliveredValue: Math.round(deliveredValue * 100) / 100,
    activeRiders: perRider.size,
    topRider,
  };
}

/** "+3 vs yesterday", "−2 vs last week", "same as last month" */
export function compareText(current: number, previous: number, previousLabel: string): { text: string; trend: 'up' | 'down' | 'same' } {
  const diff = Math.round((current - previous) * 100) / 100;
  if (diff === 0) return { text: `same as ${previousLabel}`, trend: 'same' };
  return { text: `${diff > 0 ? '+' : '−'}${Math.abs(diff)} vs ${previousLabel}`, trend: diff > 0 ? 'up' : 'down' };
}
