import type {
  Coupon,
  CustomerCoupon,
  Order,
  OrderItem,
  ProblemReport,
  ReturnRefundItem,
  ReturnRefundRequest,
  ReturnRefundStatus,
  UserRole,
} from '../types/medex';

export interface CouponValidationInput {
  coupon: Coupon;
  residentId: number;
  merchantId: number;
  cartItems: Array<{ product_id: number; quantity: number; unit_price: number }>;
  subtotal: number;
  customerClaim?: CustomerCoupon | null;
  residentPreviousOrdersCount: number;
  residentCouponUsageCount: number;
  now?: Date;
}

export interface CouponValidationResult {
  valid: boolean;
  discountAmount: number;
  finalDiscountedSubtotal: number;
  reason: string | null;
}

export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function validateAndCalculateCouponDiscount(
  input: CouponValidationInput
): CouponValidationResult {
  const { coupon, merchantId, cartItems, subtotal } = input;
  const now = input.now ?? new Date();
  const safeSubtotal = Math.max(0, Number(subtotal.toFixed(2)));

  if (!coupon.is_active) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'This coupon is currently inactive.',
    };
  }

  const startsMs = new Date(coupon.starts_at).getTime();
  if (Number.isFinite(startsMs) && now.getTime() < startsMs) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'This promotion has not started yet.',
    };
  }

  const expiresMs = new Date(coupon.expires_at).getTime();
  if (Number.isFinite(expiresMs) && now.getTime() > expiresMs) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'This coupon has expired.',
    };
  }

  if (coupon.usage_limit_total !== null && coupon.times_used >= coupon.usage_limit_total) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'This coupon has reached its maximum total redemptions.',
    };
  }

  if (input.residentCouponUsageCount >= Math.max(1, coupon.usage_limit_per_user)) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: `You have already reached the per-customer limit (${coupon.usage_limit_per_user}) for this coupon.`,
    };
  }

  if (input.customerClaim && input.customerClaim.status === 'expired') {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'Your claimed voucher has expired.',
    };
  }

  if (coupon.target_segment === 'new_customer' && input.residentPreviousOrdersCount > 0) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'This promo is exclusive to first-time MedEx customers.',
    };
  }

  if (coupon.target_segment === 'repeat_customer' && input.residentPreviousOrdersCount === 0) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'This promo requires at least one previous completed order.',
    };
  }

  if (
    coupon.target_segment === 'selected_customers' &&
    coupon.eligible_resident_ids.length > 0 &&
    !coupon.eligible_resident_ids.includes(input.residentId)
  ) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'Your account is not eligible for this targeted promo.',
    };
  }

  if (
    coupon.applicable_merchant_ids.length > 0 &&
    !coupon.applicable_merchant_ids.includes(merchantId)
  ) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'This coupon is not valid for the selected pharmacy store.',
    };
  }

  const eligibleItems =
    coupon.applicable_product_ids.length > 0
      ? cartItems.filter((item) => coupon.applicable_product_ids.includes(item.product_id))
      : cartItems;

  if (eligibleItems.length === 0) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: 'None of the items in your cart qualify for this coupon.',
    };
  }

  const eligibleSubtotal = Number(
    eligibleItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0).toFixed(2)
  );

  if (safeSubtotal < coupon.min_purchase_amount) {
    return {
      valid: false,
      discountAmount: 0,
      finalDiscountedSubtotal: safeSubtotal,
      reason: `Minimum spend of ₱${coupon.min_purchase_amount.toFixed(2)} is required.`,
    };
  }

  let rawDiscount = 0;
  if (coupon.discount_type === 'percentage') {
    rawDiscount = (eligibleSubtotal * coupon.discount_value) / 100;
    if (coupon.max_discount_amount !== null && coupon.max_discount_amount > 0) {
      rawDiscount = Math.min(rawDiscount, coupon.max_discount_amount);
    }
  } else {
    rawDiscount = coupon.discount_value;
  }

  const boundedDiscount = Number(Math.max(0, Math.min(rawDiscount, eligibleSubtotal, safeSubtotal)).toFixed(2));
  const finalSubtotal = Number(Math.max(0, safeSubtotal - boundedDiscount).toFixed(2));

  return {
    valid: true,
    discountAmount: boundedDiscount,
    finalDiscountedSubtotal: finalSubtotal,
    reason: null,
  };
}

export function canCustomerClaimCoupon(input: {
  coupon: Coupon;
  residentId: number;
  existingClaims: CustomerCoupon[];
  residentPreviousOrdersCount: number;
  now?: Date;
}): { ok: boolean; error: string | null } {
  const { coupon, residentId, existingClaims, residentPreviousOrdersCount } = input;
  const now = input.now ?? new Date();
  if (!coupon.is_active) {
    return { ok: false, error: 'This coupon is no longer active.' };
  }
  const expiresMs = new Date(coupon.expires_at).getTime();
  if (Number.isFinite(expiresMs) && now.getTime() > expiresMs) {
    return { ok: false, error: 'This coupon has already expired.' };
  }
  if (coupon.usage_limit_total !== null && coupon.times_used >= coupon.usage_limit_total) {
    return { ok: false, error: 'All redemptions for this coupon have been claimed.' };
  }
  if (
    coupon.target_segment === 'selected_customers' &&
    coupon.eligible_resident_ids.length > 0 &&
    !coupon.eligible_resident_ids.includes(residentId)
  ) {
    return { ok: false, error: 'This coupon is restricted to selected customer accounts.' };
  }
  if (coupon.target_segment === 'new_customer' && residentPreviousOrdersCount > 0) {
    return { ok: false, error: 'Only new customers can claim this welcome promo.' };
  }
  if (coupon.target_segment === 'repeat_customer' && residentPreviousOrdersCount === 0) {
    return { ok: false, error: 'Complete an order first to unlock this repeat-customer promo.' };
  }
  const activeClaim = existingClaims.find(
    (c) => c.coupon_id === coupon.coupon_id && c.resident_id === residentId && c.status === 'claimed'
  );
  if (activeClaim) {
    return { ok: false, error: 'You have already claimed this coupon.' };
  }
  const usedCount = existingClaims.filter(
    (c) => c.coupon_id === coupon.coupon_id && c.resident_id === residentId && c.status === 'used'
  ).length;
  if (usedCount >= Math.max(1, coupon.usage_limit_per_user)) {
    return { ok: false, error: 'You have reached the maximum claim/usage limit for this coupon.' };
  }
  return { ok: true, error: null };
}

export function buildUniqueReturnRefCode(date: Date = new Date()): string {
  const yy = String(date.getUTCFullYear()).slice(-2);
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `RET-${yy}${mm}${dd}-${suffix}`;
}

export function canRequestReturnRefund(
  order: Pick<Order, 'status' | 'resident_id' | 'total_amount'>,
  residentId: number,
  existingReturns: Pick<ReturnRefundRequest, 'order_id' | 'status'>[]
): { ok: boolean; error: string | null } {
  if (order.resident_id !== residentId) {
    return { ok: false, error: 'You can only request a return/refund for your own order.' };
  }
  if (order.status !== 'delivered') {
    return { ok: false, error: 'Return or refund requests are only available after delivery.' };
  }
  const openExisting = existingReturns.find(
    (r) =>
      r.order_id === (order as unknown as { order_id: number }).order_id &&
      r.status !== 'cs_dismissed'
  );
  if (openExisting) {
    return { ok: false, error: 'A return/refund request already exists for this order.' };
  }
  return { ok: true, error: null };
}

export function canTransitionReturnRefundStatus(
  current: ReturnRefundStatus,
  next: ReturnRefundStatus,
  actorRole: UserRole
): boolean {
  if (current === next) return false;
  if (current === 'refunded' || current === 'cs_dismissed') {
    return false;
  }
  // Customer Service approved it: the only step left is sending the money.
  if (current === 'cs_resolved') {
    return (
      next === 'refunded' &&
      (actorRole === 'merchant' || actorRole === 'customer_service' || actorRole === 'admin')
    );
  }

  // Realistic flow — a refund is never instant:
  //   requested -> store_approved (customer returns the item) -> item_received (refund in process) -> refunded
  //   missing items have nothing to return, so the store can go requested -> item_received directly.
  // "refunded" is only reachable from item_received, or after Customer Service approves (cs_resolved).

  // Store / Merchant handles first-line response
  if (actorRole === 'merchant') {
    if (current === 'requested') {
      return next === 'store_approved' || next === 'store_rejected' || next === 'item_received';
    }
    if (current === 'store_approved') return next === 'item_received';
    if (current === 'item_received') return next === 'refunded';
    return false;
  }

  // Customer can escalate if the store rejected it or it is taking too long
  if (actorRole === 'resident') {
    if (next === 'escalated') {
      return (
        current === 'requested' ||
        current === 'store_rejected' ||
        current === 'store_approved' ||
        current === 'item_received'
      );
    }
    return false;
  }

  // Customer Service or Global Admin resolves disputes; approving starts the refund process
  if (actorRole === 'customer_service' || actorRole === 'admin') {
    if (
      current === 'escalated' ||
      current === 'requested' ||
      current === 'store_rejected' ||
      current === 'store_approved'
    ) {
      return next === 'cs_resolved' || next === 'cs_dismissed';
    }
    if (current === 'item_received') return next === 'refunded' || next === 'cs_dismissed';
    return false;
  }

  return false;
}

/** Statuses that are finished (no more actions). cs_resolved is NOT final: the refund still has to be sent. */
export function isReturnRefundClosed(status: ReturnRefundStatus): boolean {
  return status === 'refunded' || status === 'cs_dismissed' || status === 'store_rejected';
}

/** Plain-language status shown to customers, pharmacies and CS. */
export const RETURN_STATUS_INFO: Record<
  ReturnRefundStatus,
  { label: string; detail: string; tone: 'amber' | 'sky' | 'purple' | 'emerald' | 'red' | 'slate' }
> = {
  requested: {
    label: 'Pending review',
    detail: 'Waiting for the pharmacy to review your request and photos.',
    tone: 'amber',
  },
  store_approved: {
    label: 'Approved – return the item',
    detail: 'Hand the item to the MedEx rider or bring it to the pharmacy. Your refund starts once they receive it.',
    tone: 'sky',
  },
  item_received: {
    label: 'Refund in process',
    detail: 'The pharmacy confirmed your return. The refund is being sent (usually 1–3 business days).',
    tone: 'purple',
  },
  cs_resolved: {
    label: 'Approved by Customer Service – refund in process',
    detail: 'Customer Service approved your refund. It is being sent (usually 1–3 business days).',
    tone: 'purple',
  },
  refunded: {
    label: 'Refunded',
    detail: 'Your refund has been sent.',
    tone: 'emerald',
  },
  store_rejected: {
    label: 'Rejected by pharmacy',
    detail: 'The pharmacy did not approve this request. You can ask Customer Service to review it.',
    tone: 'red',
  },
  escalated: {
    label: 'Under Customer Service review',
    detail: 'Customer Service is reviewing your request.',
    tone: 'amber',
  },
  cs_dismissed: {
    label: 'Closed – no refund',
    detail: 'Customer Service reviewed your request and closed it without a refund.',
    tone: 'slate',
  },
};

/** Progress tracker steps; returns the index of the current step (0-based). */
export const RETURN_TRACKER_STEPS = ['Submitted', 'Pharmacy review', 'Item returned', 'Refund in process', 'Refunded'];
export function getReturnTrackerStep(status: ReturnRefundStatus): number {
  switch (status) {
    case 'requested':
    case 'escalated':
    case 'store_rejected':
      return 1;
    case 'store_approved':
      return 2;
    case 'item_received':
    case 'cs_resolved':
      return 3;
    case 'refunded':
      return 4;
    default:
      return 1;
  }
}

/**
 * Builds the return items and the exact refund amount from the order's own lines
 * (unit price actually paid x quantity returned). Quantities above what was ordered are rejected.
 */
export function buildReturnItems(
  orderItems: Array<Pick<OrderItem, 'order_item_id' | 'product_id' | 'product_name' | 'unit_price' | 'quantity'>>,
  selections: Array<{ order_item_id: number; quantity: number }>
): { ok: true; items: ReturnRefundItem[]; amount: number } | { ok: false; error: string } {
  const items: ReturnRefundItem[] = [];
  for (const sel of selections) {
    const qty = Math.floor(Number(sel.quantity));
    if (!qty || qty < 1) continue;
    const line = orderItems.find((oi) => oi.order_item_id === Number(sel.order_item_id));
    if (!line) return { ok: false, error: 'One of the selected items is not part of this order.' };
    if (qty > line.quantity) {
      return { ok: false, error: `You can return at most ${line.quantity} of ${line.product_name}.` };
    }
    items.push({
      order_item_id: line.order_item_id,
      product_id: line.product_id,
      product_name: line.product_name,
      unit_price: Number(line.unit_price),
      quantity: qty,
    });
  }
  if (items.length === 0) return { ok: false, error: 'Select at least one item to return.' };
  const amount = Math.round(items.reduce((s, it) => s + it.unit_price * it.quantity, 0) * 100) / 100;
  return { ok: true, items, amount };
}

export const MAX_RETURN_PHOTOS = 3;
export const MIN_RETURN_PHOTOS = 1;
/** Each photo must be a raster image data URL under ~3 MB. */
export function validateReturnPhotos(photos: unknown): { ok: true; photos: string[] } | { ok: false; error: string } {
  const list = Array.isArray(photos) ? photos.filter((p) => typeof p === 'string') as string[] : [];
  if (list.length < MIN_RETURN_PHOTOS) return { ok: false, error: 'Please add at least 1 photo of the item or problem.' };
  if (list.length > MAX_RETURN_PHOTOS) return { ok: false, error: `You can add up to ${MAX_RETURN_PHOTOS} photos only.` };
  for (const p of list) {
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p)) {
      return { ok: false, error: 'Photos must be JPG, PNG or WEBP images.' };
    }
    if (p.length > 4_000_000) return { ok: false, error: 'One of the photos is too large.' };
  }
  return { ok: true, photos: list };
}

export function canEscalateProblemReportToCS(
  report: Pick<ProblemReport, 'user_id' | 'status'>,
  actorUserId: number,
  actorRole: UserRole
): { ok: boolean; error: string | null } {
  if (actorRole !== 'resident' && actorRole !== 'admin') {
    return { ok: false, error: 'Only the reporting customer or Admin can escalate a complaint.' };
  }
  if (actorRole === 'resident' && report.user_id !== actorUserId) {
    return { ok: false, error: 'You can only escalate your own problem report.' };
  }
  if (report.status === 'resolved' || report.status === 'dismissed') {
    return { ok: false, error: 'Closed reports cannot be escalated.' };
  }
  if (report.status === 'escalated') {
    return { ok: false, error: 'This complaint is already escalated to Customer Service.' };
  }
  return { ok: true, error: null };
}
