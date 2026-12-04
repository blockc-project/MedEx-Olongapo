import test from 'node:test';
import assert from 'node:assert/strict';
import { compareText, getPeriodRange, msUntilNextManilaMidnight, summarizeDeliveries } from './deliverySummary.ts';
import type { Order } from '../types/medex';

// 2026-11-28 10:30 AM Manila = 02:30 UTC (a Saturday)
const NOW = new Date('2026-11-28T02:30:00Z');
const iso = (d: Date) => d.toISOString();

test('day starts at 12:00 AM Manila time', () => {
  const r = getPeriodRange('day', NOW);
  assert.equal(iso(r.start), '2026-11-27T16:00:00.000Z'); // Nov 28 00:00 Manila
  assert.equal(iso(r.end), '2026-11-28T16:00:00.000Z');
  assert.equal(iso(r.prevStart), '2026-11-26T16:00:00.000Z');
});

test('late night Manila still counts as the same day', () => {
  // 11:50 PM Manila on Nov 28 = 15:50 UTC
  const r = getPeriodRange('day', new Date('2026-11-28T15:50:00Z'));
  assert.equal(iso(r.start), '2026-11-27T16:00:00.000Z');
  // 12:10 AM Manila on Nov 29 = 16:10 UTC → new day
  const r2 = getPeriodRange('day', new Date('2026-11-28T16:10:00Z'));
  assert.equal(iso(r2.start), '2026-11-28T16:00:00.000Z');
});

test('week starts Monday, month and year boundaries', () => {
  assert.equal(iso(getPeriodRange('week', NOW).start), '2026-11-22T16:00:00.000Z'); // Mon Nov 23 Manila
  const m = getPeriodRange('month', NOW);
  assert.equal(iso(m.start), '2026-10-31T16:00:00.000Z'); // Nov 1 Manila
  assert.equal(iso(m.prevStart), '2026-09-30T16:00:00.000Z'); // Oct 1 Manila
  assert.equal(iso(getPeriodRange('year', NOW).start), '2025-12-31T16:00:00.000Z'); // Jan 1 2026 Manila
  // January → previous month is December of last year
  const jan = getPeriodRange('month', new Date('2027-01-10T02:00:00Z'));
  assert.equal(iso(jan.prevStart), '2026-11-30T16:00:00.000Z');
});

test('minutes until midnight', () => {
  assert.equal(msUntilNextManilaMidnight(NOW), 13.5 * 60 * 60 * 1000);
});

test('summary counts delivered by delivery time and averages pickup→drop-off', () => {
  const base = { delivery_fee: 45, total_amount: 300, placed_at: '2026-11-28T01:00:00Z' };
  const orders = [
    { ...base, status: 'delivered', delivery: { rider_id: 20, status: 'delivered', picked_up_at: '2026-11-28T01:10:00Z', delivered_at: '2026-11-28T01:40:00Z' } },
    { ...base, status: 'delivered', delivery: { rider_id: 20, status: 'delivered', picked_up_at: '2026-11-28T02:00:00Z', delivered_at: '2026-11-28T02:20:00Z' } },
    { ...base, status: 'delivered', delivery: { rider_id: 21, status: 'delivered', delivered_at: '2026-11-20T02:20:00Z' } }, // other day
    { ...base, status: 'cancelled' },
  ] as unknown as Order[];
  const r = getPeriodRange('day', NOW);
  const s = summarizeDeliveries(orders, r.start, r.end);
  assert.equal(s.completed, 2);
  assert.equal(s.cancelled, 1);
  assert.equal(s.avgDeliveryMinutes, 25);
  assert.equal(s.riderFees, 90);
  assert.deepEqual(s.topRider, { riderId: 20, count: 2 });
});

test('compare text', () => {
  assert.deepEqual(compareText(5, 3, 'yesterday'), { text: '+2 vs yesterday', trend: 'up' });
  assert.deepEqual(compareText(1, 4, 'last week'), { text: '−3 vs last week', trend: 'down' });
  assert.equal(compareText(2, 2, 'last month').trend, 'same');
});
