import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  MessageSquare,
  RotateCcw,
  Search,
  Siren,
} from 'lucide-react';
import { useMedEx } from '../../context/MedExContext';
import type {
  ProblemReport,
  ProblemReportPriority,
  ProblemReportStatus,
  ReturnRefundStatus,
} from '../../types/medex';
import { RETURN_STATUS_INFO } from '../../utils/couponRules';
import {
  STORE_RESPONSE_DEADLINE_HOURS,
  formatPHP,
  formatTimeLeft,
  getStoreResponseDeadline,
} from '../../utils/medexRules';
import type { CustomerServiceSection } from '../layout/RoleDashboards';

interface CustomerServicePortalViewProps {
  section: CustomerServiceSection;
}

const CATEGORY_TAGS = [
  'Product Issue',
  'Delivery Delay',
  'Store Conduct',
  'Refund Dispute',
  'App / Technical',
  'Billing / Payment',
];

// Ticket priority: Customer Service decides how urgent a complaint is after receiving it.
const PRIORITY_META: Record<
  ProblemReportPriority,
  { label: string; hint: string; rank: number; badge: string; button: string; border: string }
> = {
  urgent: {
    label: 'Urgent',
    hint: "Customer's health is at risk (e.g. sick and needs medicine now)",
    rank: 0,
    badge: 'bg-red-600 text-white',
    button: 'border-red-500 bg-red-600 text-white',
    border: 'border-l-red-600',
  },
  high: {
    label: 'High',
    hint: 'Serious problem, handle today',
    rank: 2,
    badge: 'bg-orange-500 text-white',
    button: 'border-orange-500 bg-orange-500 text-white',
    border: 'border-l-orange-500',
  },
  normal: {
    label: 'Normal',
    hint: 'Regular complaint',
    rank: 3,
    badge: 'bg-sky-600 text-white',
    button: 'border-sky-600 bg-sky-600 text-white',
    border: 'border-l-sky-600',
  },
  low: {
    label: 'Low',
    hint: 'Minor issue or suggestion',
    rank: 4,
    badge: 'bg-slate-500 text-white',
    button: 'border-slate-500 bg-slate-500 text-white',
    border: 'border-l-slate-400',
  },
};
const PRIORITY_ORDER: ProblemReportPriority[] = ['urgent', 'high', 'normal', 'low'];
// Not yet assessed tickets sit right after Urgent so they get reviewed quickly.
const UNSET_RANK = 1;

// Words in a complaint that suggest a health emergency (English + Filipino).
const HEALTH_WORDS = [
  'emergency', 'urgent', 'sick', 'hospital', 'fever', 'asthma', 'diabetes', 'insulin',
  'maintenance', 'heart', 'seizure', 'pregnant', 'senior', 'pwd', 'baby', 'infant',
  'can\'t breathe', 'medicine now', 'masakit', 'may sakit', 'lagnat', 'hika', 'buntis',
  'kailangan', 'agad', 'ngayon',
];
const findHealthWords = (text: string) => {
  const lower = text.toLowerCase();
  return HEALTH_WORDS.filter((w) => lower.includes(w));
};
const isClosedReport = (r: ProblemReport) => r.status === 'resolved' || r.status === 'dismissed';
// Pharmacy reports go to the store first. CS only takes over once the ticket is escalated
// (by the customer, or automatically after STORE_RESPONSE_DEADLINE_HOURS with no store response).
const isWithStore = (r: ProblemReport) =>
  r.merchant_id != null && !r.escalated_at && r.status !== 'escalated';
const priorityRank = (r: ProblemReport) => (r.priority ? PRIORITY_META[r.priority].rank : UNSET_RANK);

export const CustomerServicePortalView: React.FC<CustomerServicePortalViewProps> = ({
  section,
}) => {
  const {
    state,
    hasCurrentPermission,
    updateProblemReportStatus,
    setProblemReportPriority,
    moderatePharmacyReview,
    resolveReturnAsCS,
  } = useMedEx();

  const canManageCS = hasCurrentPermission('complaints:manage_cs');
  const canResolveReturns = hasCurrentPermission('returns:resolve_dispute');
  const canModerateReviews = hasCurrentPermission('feedback:moderate');

  const [ticketFilter, setTicketFilter] = useState<
    'all' | 'open' | 'acknowledged' | 'escalated' | 'resolved' | 'dismissed'
  >('all');
  const [returnFilter, setReturnFilter] = useState<'all' | 'escalated' | 'open' | 'closed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [ticketScope, setTicketScope] = useState<'cs' | 'store'>('cs');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'unset' | ProblemReportPriority>('all');
  const [priorityReasonByReport, setPriorityReasonByReport] = useState<Record<number, string>>({});

  const [noteByReport, setNoteByReport] = useState<Record<number, string>>({});
  const [csNotesByReport, setCsNotesByReport] = useState<Record<number, string>>({});
  const [tagByReport, setTagByReport] = useState<Record<number, string>>({});

  const [csReturnNotes, setCsReturnNotes] = useState<Record<number, string>>({});
  const [csReturnResolution, setCsReturnResolution] = useState<Record<number, string>>({});
  const [csApprovedAmount, setCsApprovedAmount] = useState<Record<number, string>>({});
  const [csRefundRef, setCsRefundRef] = useState<Record<number, string>>({});
  const [reviewModerationReason, setReviewModerationReason] = useState<Record<number, string>>({});

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const stats = useMemo(() => {
    const open = state.problemReports.filter(
      (r) => r.status === 'open' || r.status === 'acknowledged'
    ).length;
    const escalated = state.problemReports.filter((r) => r.status === 'escalated').length;
    const resolved = state.problemReports.filter((r) => r.status === 'resolved').length;
    const pendingDisputes = state.returnRequests.filter(
      (r) => r.status === 'escalated' || r.status === 'store_rejected' || r.status === 'requested'
    ).length;
    const active = state.problemReports.filter((r) => !isClosedReport(r) && !isWithStore(r));
    const withStore = state.problemReports.filter((r) => isWithStore(r) && !isClosedReport(r)).length;
    const urgentOpen = active.filter((r) => r.priority === 'urgent').length;
    const needsPriority = active.filter((r) => !r.priority).length;
    return { open, escalated, resolved, pendingDisputes, urgentOpen, needsPriority, withStore };
  }, [state.problemReports, state.returnRequests]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...state.problemReports]
      .sort((a, b) => {
        const closedA = isClosedReport(a) ? 1 : 0;
        const closedB = isClosedReport(b) ? 1 : 0;
        if (closedA !== closedB) return closedA - closedB;
        if (!closedA) {
          const rankDiff = priorityRank(a) - priorityRank(b);
          if (rankDiff !== 0) return rankDiff;
          // Same priority: the one waiting longest comes first
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .filter((r) => {
        if (ticketScope === 'store') {
          if (!isWithStore(r) || isClosedReport(r)) return false;
        } else if (isWithStore(r)) {
          return false;
        }
        if (ticketFilter !== 'all' && r.status !== ticketFilter) return false;
        if (priorityFilter === 'unset' && r.priority) return false;
        if (priorityFilter !== 'all' && priorityFilter !== 'unset' && r.priority !== priorityFilter) {
          return false;
        }
        if (!q) return true;
        const merchant = state.merchants.find((m) => m.merchant_id === r.merchant_id);
        return (
          r.reference_code.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.category_code.toLowerCase().includes(q) ||
          (merchant?.shop_name || '').toLowerCase().includes(q)
        );
      });
  }, [state.problemReports, state.merchants, ticketFilter, priorityFilter, ticketScope, searchQuery]);

  const handleSetPriority = async (report: ProblemReport, priority: ProblemReportPriority) => {
    setBusyKey(`priority-${report.report_id}`);
    const res = await setProblemReportPriority(
      report.report_id,
      priority,
      priorityReasonByReport[report.report_id] ?? report.priority_reason ?? ''
    );
    setBusyKey(null);
    setFeedback(
      res.ok
        ? { ok: true, text: `${report.reference_code} set to ${PRIORITY_META[priority].label} priority.` }
        : { ok: false, text: res.error || 'Could not set priority.' }
    );
  };

  const filteredReturns = useMemo(() => {
    return [...state.returnRequests]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .filter((ret) => {
        if (returnFilter === 'escalated') return ret.status === 'escalated';
        if (returnFilter === 'open') {
          return ret.status !== 'refunded' && ret.status !== 'cs_dismissed';
        }
        if (returnFilter === 'closed') {
          return ret.status === 'refunded' || ret.status === 'cs_dismissed';
        }
        return true;
      });
  }, [state.returnRequests, returnFilter]);

  const handleReportTransition = (reportId: number, nextStatus: ProblemReportStatus) => {
    const report = state.problemReports.find((r) => r.report_id === reportId);
    if (!report) return;
    const replyNote = noteByReport[reportId]?.trim() || report.resolution_note || `Updated by CS to ${nextStatus}.`;
    const internalCsNotes = csNotesByReport[reportId] ?? report.cs_notes ?? '';
    const tag = tagByReport[reportId] ?? report.category_tag ?? '';
    const res = updateProblemReportStatus(
      reportId,
      nextStatus,
      replyNote,
      undefined,
      internalCsNotes,
      tag
    );
    setFeedback(
      res.ok
        ? { ok: true, text: `Ticket ${report.reference_code} marked ${nextStatus}.` }
        : { ok: false, text: res.error || 'Could not update ticket status.' }
    );
  };

  const handleReturnDecision = async (returnId: number, status: ReturnRefundStatus) => {
    const ret = state.returnRequests.find((r) => r.return_id === returnId);
    if (!ret) return;
    setBusyKey(`ret-${returnId}`);
    setFeedback(null);
    const amountRaw = csApprovedAmount[returnId];
    const approvedAmount =
      amountRaw !== undefined && amountRaw.trim() !== ''
        ? Number(amountRaw)
        : ret.requested_refund_amount;

    const res = await resolveReturnAsCS(returnId, {
      status,
      csNotes: csReturnNotes[returnId] ?? ret.cs_notes ?? undefined,
      resolutionNote:
        csReturnResolution[returnId]?.trim() ||
        (status === 'cs_resolved'
          ? 'Customer Service approved your refund. It is now being processed.'
          : status === 'refunded'
            ? ''
            : 'Customer Service reviewed the request and closed it without a refund.'),
      approvedAmount: status === 'cs_resolved' ? approvedAmount : status === 'refunded' ? undefined : 0,
      refundReference: status === 'refunded' ? (csRefundRef[returnId] || '').trim() : undefined,
    });
    setBusyKey(null);
    setFeedback(
      res.ok
        ? { ok: true, text: `Return ${ret.reference_code}: ${RETURN_STATUS_INFO[status].label}.` }
        : { ok: false, text: res.error || 'Failed to resolve return dispute.' }
    );
  };

  const handleModerateReview = (reviewId: number, nextStatus: 'visible' | 'hidden') => {
    const reason =
      reviewModerationReason[reviewId]?.trim() ||
      (nextStatus === 'hidden'
        ? 'Hidden by Customer Service for policy/privacy review.'
        : 'Restored by Customer Service after review.');
    const res = moderatePharmacyReview(reviewId, nextStatus, reason);
    setFeedback(
      res.ok
        ? { ok: true, text: `Review #${reviewId} set to ${nextStatus}.` }
        : { ok: false, text: res.error || 'Could not moderate review.' }
    );
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="medex-glass rounded-2xl border p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Open / Acknowledged
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
            {stats.open}
          </p>
        </div>
        <div className="medex-glass rounded-2xl border p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Escalated to CS
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-red-700 dark:text-red-300 tabular-nums">
            {stats.escalated}
          </p>
        </div>
        <div className="medex-glass rounded-2xl border p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Return Disputes
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-sky-700 dark:text-sky-300 tabular-nums">
            {stats.pendingDisputes}
          </p>
        </div>
        <div className="medex-glass rounded-2xl border p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Resolved Tickets
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
            {stats.resolved}
          </p>
        </div>
      </section>

      {feedback && (
        <div
          role={feedback.ok ? 'status' : 'alert'}
          className={`rounded-2xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            feedback.ok
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-950 dark:text-emerald-100'
              : 'border-red-400/45 bg-red-500/15 text-red-950 dark:text-red-100'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {section === 'complaints' && (
        <section className="space-y-4">
          <div className="medex-glass rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Headphones className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <span>Complaints, Store Escalations &amp; Ticket Triage</span>
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Track store first-line responses, tag complaints, add internal CS notes, and resolve escalations.
              </p>
            </div>
            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ref code, store, keyword..."
                className="w-full rounded-xl border border-white/65 dark:border-white/15 bg-white/70 dark:bg-slate-950/45 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['all', 'escalated', 'open', 'acknowledged', 'resolved', 'dismissed'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTicketFilter(st)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold capitalize ${
                    ticketFilter === st
                      ? 'bg-teal-600 text-white border-teal-500'
                      : 'medex-glass-subtle text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {st}
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTicketScope('cs')}
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
                ticketScope === 'cs'
                  ? 'bg-slate-900 dark:bg-teal-600 text-white border-transparent'
                  : 'medex-glass-subtle text-slate-700 dark:text-slate-200'
              }`}
            >
              Customer Service queue
            </button>
            <button
              type="button"
              onClick={() => setTicketScope('store')}
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
                ticketScope === 'store'
                  ? 'bg-slate-900 dark:bg-teal-600 text-white border-transparent'
                  : 'medex-glass-subtle text-slate-700 dark:text-slate-200'
              }`}
            >
              With the store ({stats.withStore})
            </button>
          </div>
          {ticketScope === 'store' && (
            <p className="rounded-xl border border-sky-300/60 bg-sky-500/10 px-3 py-2 text-xs text-sky-900 dark:text-sky-100">
              View only. These pharmacy reports are still with the store. If the store does not acknowledge
              a report within {STORE_RESPONSE_DEADLINE_HOURS} hours, it moves to your queue automatically.
            </p>
          )}

          {ticketScope === 'cs' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setPriorityFilter('urgent')}
              className={`rounded-2xl border p-4 text-left ${
                stats.urgentOpen > 0
                  ? 'border-red-400 bg-red-500/10 dark:bg-red-950/40'
                  : 'medex-glass'
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-300 flex items-center gap-1.5">
                <Siren className="w-3.5 h-3.5" /> Urgent tickets open
              </p>
              <p className="font-display text-2xl font-bold text-red-700 dark:text-red-300 tabular-nums">
                {stats.urgentOpen}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">Handle these first.</p>
            </button>
            <button
              type="button"
              onClick={() => setPriorityFilter('unset')}
              className={`rounded-2xl border p-4 text-left ${
                stats.needsPriority > 0
                  ? 'border-purple-400 bg-purple-500/10 dark:bg-purple-950/40'
                  : 'medex-glass'
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                Needs priority
              </p>
              <p className="font-display text-2xl font-bold text-purple-700 dark:text-purple-300 tabular-nums">
                {stats.needsPriority}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                New tickets waiting for you to decide how urgent they are.
              </p>
            </button>
          </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Priority:</span>
            {(['all', 'urgent', 'unset', 'high', 'normal', 'low'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  priorityFilter === p
                    ? 'bg-teal-600 text-white border-teal-500'
                    : 'medex-glass-subtle text-slate-700 dark:text-slate-200'
                }`}
              >
                {p === 'all' ? 'All' : p === 'unset' ? 'Needs priority' : PRIORITY_META[p].label}
              </button>
            ))}
          </div>

          {filteredReports.length === 0 ? (
            <div className="medex-glass rounded-2xl border p-8 text-center text-xs text-slate-600 dark:text-slate-300">
              No complaints or escalations match this filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((r) => {
                const merchant = state.merchants.find((m) => m.merchant_id === r.merchant_id);
                const resident = state.users.find((u) => u.user_id === r.user_id);
                const order = state.orders.find((o) => o.order_id === r.order_id);
                const closed = isClosedReport(r);
                const pMeta = r.priority ? PRIORITY_META[r.priority] : null;
                const household = state.householdFlags.find((h) => h.user_id === r.user_id);
                const householdNotes = household
                  ? [
                      household.has_senior && 'Senior citizen',
                      household.has_pwd && 'PWD',
                      household.has_pregnant_member && 'Pregnant member',
                      household.has_young_child && 'Young child',
                    ].filter(Boolean)
                  : [];
                const healthWords = findHealthWords(r.description);
                const storeStage = isWithStore(r);
                const deadline = getStoreResponseDeadline(r);
                return (
                  <article
                    key={r.report_id}
                    className={`medex-glass rounded-2xl border border-l-4 p-4 space-y-3 ${
                      storeStage
                        ? 'border-l-sky-400'
                        : pMeta
                          ? pMeta.border
                          : closed
                            ? 'border-l-slate-300 dark:border-l-slate-700'
                            : 'border-l-purple-500'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                              pMeta
                                ? pMeta.badge
                                : 'border border-dashed border-purple-500 text-purple-700 dark:text-purple-300'
                            }`}
                          >
                            {pMeta ? `${pMeta.label} priority` : storeStage ? 'With store' : 'Needs priority'}
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {r.reference_code}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${
                              r.status === 'escalated'
                                ? 'bg-red-500/20 text-red-800 dark:text-red-200'
                                : r.status === 'resolved'
                                  ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                  : 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                            }`}
                          >
                            {r.status}
                          </span>
                          <span className="rounded-md bg-white/60 dark:bg-slate-900/50 border border-white/50 dark:border-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                            Source: {r.source} · {r.category_code}
                          </span>
                          {r.store_responded_at ? (
                            <span className="rounded-md bg-teal-500/15 text-teal-800 dark:text-teal-200 px-2 py-0.5 text-[11px] font-semibold">
                              Store Responded
                            </span>
                          ) : (
                            r.merchant_id && (
                              <span className="rounded-md bg-slate-500/15 text-slate-700 dark:text-slate-300 px-2 py-0.5 text-[11px]">
                                Awaiting Store Response
                              </span>
                            )
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Customer:{' '}
                          {r.is_anonymous
                            ? 'Anonymous Resident'
                            : resident
                              ? `${resident.first_name} ${resident.last_name}`
                              : `User #${r.user_id}`}
                          {merchant ? ` · Store: ${merchant.shop_name}` : ''}
                          {order ? ` · Order: ${order.order_code}` : ''}
                        </p>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(r.created_at).toLocaleString()}
                      </span>
                    </div>

                    <p className="text-xs text-slate-800 dark:text-slate-100 rounded-xl medex-glass-subtle border p-3">
                      {r.description}
                    </p>

                    {r.escalated_reason && (
                      <div className="rounded-xl border border-red-400/35 bg-red-500/10 p-2.5 text-xs text-red-900 dark:text-red-100">
                        <strong>Escalation Reason:</strong> {r.escalated_reason}
                      </div>
                    )}

                    {storeStage && (
                      <p className="rounded-lg bg-sky-500/10 border border-sky-300/60 px-3 py-2 text-[11px] font-semibold text-sky-900 dark:text-sky-100">
                        {deadline.state === 'waiting'
                          ? `With the store · moves to Customer Service in ${formatTimeLeft(deadline.msLeft)} if not acknowledged`
                          : deadline.state === 'overdue'
                            ? 'Store missed the deadline · moving to Customer Service on the next check'
                            : 'Store has acknowledged this report and is handling it'}
                      </p>
                    )}
                    {r.escalated_reason?.startsWith('Auto-escalated') && (
                      <p className="text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                        Auto-escalated: the store did not respond within {STORE_RESPONSE_DEADLINE_HOURS} hours.
                      </p>
                    )}

                    {(householdNotes.length > 0 || healthWords.length > 0) && !closed && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">Things to consider:</span>
                        {householdNotes.map((n) => (
                          <span key={String(n)} className="rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-200 px-2 py-0.5 font-semibold">
                            Household: {n}
                          </span>
                        ))}
                        {healthWords.length > 0 && (
                          <span className="rounded-md bg-red-500/10 text-red-800 dark:text-red-200 px-2 py-0.5 font-semibold">
                            Mentions: {healthWords.slice(0, 4).join(', ')}
                          </span>
                        )}
                      </div>
                    )}

                    {r.priority && r.priority_set_by_name && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Priority set by <strong>{r.priority_set_by_name}</strong>
                        {r.priority_set_at ? ` · ${new Date(r.priority_set_at).toLocaleString()}` : ''}
                        {r.priority_reason ? ` — "${r.priority_reason}"` : ''}
                      </p>
                    )}

                    {canManageCS && !closed && !storeStage && (
                      <div className="rounded-xl border border-white/60 dark:border-white/10 bg-white/40 dark:bg-slate-900/30 p-3 space-y-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          How urgent is this complaint?
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {PRIORITY_ORDER.map((p) => {
                            const meta = PRIORITY_META[p];
                            const selected = r.priority === p;
                            return (
                              <button
                                key={p}
                                type="button"
                                disabled={busyKey === `priority-${r.report_id}`}
                                onClick={() => void handleSetPriority(r, p)}
                                title={meta.hint}
                                aria-pressed={selected}
                                className={`rounded-xl border-2 px-2.5 py-2 text-left transition-colors ${
                                  selected
                                    ? meta.button
                                    : 'border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-950/40 text-slate-800 dark:text-slate-100 hover:border-slate-400'
                                }`}
                              >
                                <span className="block text-xs font-bold">{meta.label}</span>
                                <span className={`block text-[10px] leading-snug ${selected ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'}`}>
                                  {meta.hint}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          value={priorityReasonByReport[r.report_id] ?? r.priority_reason ?? ''}
                          onChange={(e) =>
                            setPriorityReasonByReport((prev) => ({ ...prev, [r.report_id]: e.target.value }))
                          }
                          placeholder="Why this priority? (optional, e.g. senior with diabetes, needs Metformin today)"
                          className="w-full rounded-xl border border-white/65 dark:border-white/15 bg-white/75 dark:bg-slate-950/50 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    )}

                    {canManageCS && !storeStage && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                        <select
                          aria-label={`Category tag for ${r.reference_code}`}
                          value={tagByReport[r.report_id] ?? r.category_tag ?? ''}
                          onChange={(e) =>
                            setTagByReport((prev) => ({
                              ...prev,
                              [r.report_id]: e.target.value,
                            }))
                          }
                          className="rounded-xl border border-white/65 dark:border-white/15 bg-white/75 dark:bg-slate-950/50 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                        >
                          <option value="">Select CS Category Tag...</option>
                          {CATEGORY_TAGS.map((tag) => (
                            <option key={tag} value={tag}>
                              {tag}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={csNotesByReport[r.report_id] ?? r.cs_notes ?? ''}
                          onChange={(e) =>
                            setCsNotesByReport((prev) => ({
                              ...prev,
                              [r.report_id]: e.target.value,
                            }))
                          }
                          placeholder="Internal CS investigation notes..."
                          className="rounded-xl border border-white/65 dark:border-white/15 bg-white/75 dark:bg-slate-950/50 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={noteByReport[r.report_id] ?? r.resolution_note ?? ''}
                          onChange={(e) =>
                            setNoteByReport((prev) => ({
                              ...prev,
                              [r.report_id]: e.target.value,
                            }))
                          }
                          placeholder="Customer-facing resolution / reply..."
                          className="rounded-xl border border-white/65 dark:border-white/15 bg-white/75 dark:bg-slate-950/50 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    )}

                    {canManageCS && !storeStage && r.status !== 'resolved' && r.status !== 'dismissed' && (
                      <div className="flex flex-wrap items-center gap-2 justify-end">
                        {r.status === 'open' && (
                          <button
                            type="button"
                            onClick={() => handleReportTransition(r.report_id, 'acknowledged')}
                            className="rounded-xl medex-glass-subtle border px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                          >
                            Acknowledge
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleReportTransition(r.report_id, 'resolved')}
                          className="rounded-xl bg-teal-600 hover:bg-teal-500 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Resolve Complaint
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportTransition(r.report_id, 'dismissed')}
                          className="rounded-xl bg-slate-700 hover:bg-slate-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {section === 'returns' && (
        <section className="space-y-4">
          <div className="medex-glass rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <span>Return &amp; Refund Disputes</span>
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Review store-rejected or escalated return requests and issue final CS refund resolutions.
              </p>
            </div>
            <div className="flex gap-2">
              {(['all', 'escalated', 'open', 'closed'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setReturnFilter(f)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold capitalize ${
                    returnFilter === f
                      ? 'bg-teal-600 text-white border-teal-500'
                      : 'medex-glass-subtle text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {filteredReturns.length === 0 ? (
            <div className="medex-glass rounded-2xl border p-8 text-center text-xs text-slate-600 dark:text-slate-300">
              No return or refund requests match this filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReturns.map((ret) => {
                const order = state.orders.find((o) => o.order_id === ret.order_id);
                const merchant = state.merchants.find((m) => m.merchant_id === ret.merchant_id);
                const resident = state.users.find((u) => u.user_id === ret.resident_id);
                const isClosed = ret.status === 'refunded' || ret.status === 'cs_dismissed';
                const refundStage = ret.status === 'cs_resolved' || ret.status === 'item_received';
                return (
                  <article key={ret.return_id} className="medex-glass rounded-2xl border p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {ret.reference_code}
                          </span>
                          <span className="rounded-md bg-teal-500/15 border border-teal-500/30 px-2 py-0.5 text-[11px] font-semibold uppercase text-teal-800 dark:text-teal-200">
                            {RETURN_STATUS_INFO[ret.status].label}
                          </span>
                          <span className="text-[11px] text-slate-600 dark:text-slate-300">
                            Reason: {ret.reason_code.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          Order: <strong>{order?.order_code || `#${ret.order_id}`}</strong> · Store:{' '}
                          <strong>{merchant?.shop_name || 'Pharmacy'}</strong> · Customer:{' '}
                          <strong>
                            {resident ? `${resident.first_name} ${resident.last_name}` : 'Resident'}
                          </strong>
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          Requested: {formatPHP(ret.requested_refund_amount)}
                        </p>
                        {ret.approved_refund_amount !== null && ret.approved_refund_amount !== undefined && (
                          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            Approved: {formatPHP(ret.approved_refund_amount)}
                          </p>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-800 dark:text-slate-100 rounded-xl medex-glass-subtle border p-3">
                      {ret.description}
                    </p>

                    {(ret.items || []).length > 0 && (
                      <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
                        {(ret.items || []).map((it) => (
                          <li key={it.order_item_id} className="flex justify-between gap-2 tabular-nums">
                            <span>
                              {it.quantity}× {it.product_name} @ {formatPHP(it.unit_price)}
                            </span>
                            <span className="font-semibold">{formatPHP(it.unit_price * it.quantity)}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {(ret.photo_urls || []).length > 0 && (
                      <div className="flex gap-2">
                        {(ret.photo_urls || []).map((src, i) => (
                          <a key={i} href={src} target="_blank" rel="noreferrer" title="Open full photo">
                            <img
                              src={src}
                              alt={`Customer photo ${i + 1}`}
                              className="w-20 h-20 rounded-lg object-cover border border-white/60 dark:border-white/10"
                            />
                          </a>
                        ))}
                      </div>
                    )}

                    {ret.status === 'refunded' && (
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        Refund sent{ret.refund_reference ? ` · Ref: ${ret.refund_reference}` : ''}
                        {ret.refunded_at ? ` · ${new Date(ret.refunded_at).toLocaleDateString()}` : ''}
                      </p>
                    )}

                    {canResolveReturns && refundStage && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="Refund reference (e.g. GCash Ref 1234 5678 9012)"
                          value={csRefundRef[ret.return_id] || ''}
                          onChange={(e) => setCsRefundRef((prev) => ({ ...prev, [ret.return_id]: e.target.value }))}
                          className="flex-1 rounded-xl border border-white/65 dark:border-white/15 bg-white/75 dark:bg-slate-950/50 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={busyKey === `ret-${ret.return_id}` || (csRefundRef[ret.return_id] || '').trim().length < 4}
                          onClick={() => void handleReturnDecision(ret.return_id, 'refunded')}
                          className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Refund sent – mark Refunded
                        </button>
                      </div>
                    )}

                    {ret.store_response_note && (
                      <div className="rounded-xl medex-glass-subtle border p-2.5 text-xs text-slate-700 dark:text-slate-200">
                        <strong>Store Response:</strong> {ret.store_response_note}
                      </div>
                    )}

                    {canResolveReturns && !isClosed && !refundStage && (
                      <div className="space-y-2.5 pt-1">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder={`Approved ₱ (${ret.requested_refund_amount})`}
                            value={csApprovedAmount[ret.return_id] ?? String(ret.requested_refund_amount)}
                            onChange={(e) =>
                              setCsApprovedAmount((prev) => ({
                                ...prev,
                                [ret.return_id]: e.target.value,
                              }))
                            }
                            className="rounded-xl border border-white/65 dark:border-white/15 bg-white/75 dark:bg-slate-950/50 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            placeholder="Internal CS dispute notes..."
                            value={csReturnNotes[ret.return_id] ?? ret.cs_notes ?? ''}
                            onChange={(e) =>
                              setCsReturnNotes((prev) => ({
                                ...prev,
                                [ret.return_id]: e.target.value,
                              }))
                            }
                            className="rounded-xl border border-white/65 dark:border-white/15 bg-white/75 dark:bg-slate-950/50 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            placeholder="Final CS resolution note to customer/store..."
                            value={csReturnResolution[ret.return_id] ?? ret.cs_resolution_note ?? ''}
                            onChange={(e) =>
                              setCsReturnResolution((prev) => ({
                                ...prev,
                                [ret.return_id]: e.target.value,
                              }))
                            }
                            className="rounded-xl border border-white/65 dark:border-white/15 bg-white/75 dark:bg-slate-950/50 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `ret-${ret.return_id}`}
                            onClick={() => void handleReturnDecision(ret.return_id, 'cs_resolved')}
                            className="rounded-xl bg-teal-600 hover:bg-teal-500 px-3.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Approve CS Refund
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `ret-${ret.return_id}`}
                            onClick={() => void handleReturnDecision(ret.return_id, 'cs_dismissed')}
                            className="rounded-xl bg-slate-700 hover:bg-slate-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Dismiss Dispute
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {section === 'reviews' && (
        <section className="space-y-4">
          <div className="medex-glass rounded-2xl border p-4">
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <span>Pharmacy Reviews Moderation</span>
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Monitor customer store reviews and hide or restore reviews violating privacy or conduct rules.
            </p>
          </div>

          <div className="space-y-3">
            {state.pharmacyReviews.map((rev) => {
              const merchant = state.merchants.find((m) => m.merchant_id === rev.merchant_id);
              return (
                <article key={rev.review_id} className="medex-glass rounded-2xl border p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {merchant?.shop_name || 'Pharmacy'} · {rev.rating} ★
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Posted {new Date(rev.created_at).toLocaleDateString()} · Status:{' '}
                        <strong className="uppercase">{rev.status}</strong>
                      </p>
                    </div>
                    {canModerateReviews && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Moderation reason..."
                          value={reviewModerationReason[rev.review_id] || ''}
                          onChange={(e) =>
                            setReviewModerationReason((prev) => ({
                              ...prev,
                              [rev.review_id]: e.target.value,
                            }))
                          }
                          className="rounded-xl border border-white/65 dark:border-white/15 bg-white/75 dark:bg-slate-950/50 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                        />
                        {rev.status === 'visible' ? (
                          <button
                            type="button"
                            onClick={() => handleModerateReview(rev.review_id, 'hidden')}
                            className="inline-flex items-center gap-1 rounded-xl bg-red-600 hover:bg-red-500 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Hide</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleModerateReview(rev.review_id, 'visible')}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-800 dark:text-slate-100">{rev.comment}</p>
                  {rev.merchant_reply && (
                    <p className="text-[11px] text-teal-800 dark:text-teal-300 bg-teal-500/10 rounded-lg px-2.5 py-1.5">
                      Store Reply: {rev.merchant_reply}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {section === 'analytics' && (
        <section className="medex-glass rounded-2xl border p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Customer Service SLA &amp; Resolution Analytics
            </h1>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl medex-glass-subtle border p-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">Complaint Resolution Rate</p>
              <p className="font-display text-2xl font-bold text-teal-700 dark:text-teal-300 tabular-nums mt-1">
                {state.problemReports.length > 0
                  ? `${Math.round((stats.resolved / state.problemReports.length) * 100)}%`
                  : '100%'}
              </p>
            </div>
            <div className="rounded-xl medex-glass-subtle border p-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">Escalation Rate</p>
              <p className="font-display text-2xl font-bold text-amber-700 dark:text-amber-300 tabular-nums mt-1">
                {state.problemReports.length > 0
                  ? `${Math.round((stats.escalated / state.problemReports.length) * 100)}%`
                  : '0%'}
              </p>
            </div>
            <div className="rounded-xl medex-glass-subtle border p-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">Total Return Cases</p>
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {state.returnRequests.length}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
