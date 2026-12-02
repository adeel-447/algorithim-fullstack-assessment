import { OrderStatus, type Order, type Refund } from "@prisma/client";
import type { ProposedAction } from "@/server/policy/types";

export type GuardrailViolationCode =
  | "ORDER_NOT_FOUND"
  | "AMOUNT_EXCEEDS_PAYMENT"
  | "ALREADY_REFUNDED"
  | "INVALID_AMOUNT"
  | "ALREADY_SHIPPED"
  | "ALREADY_CANCELLED"
  | "NOT_CANCELLABLE"
  | "ORDER_MISMATCH";

export type GuardrailResult =
  | { ok: true }
  | { ok: false; code: GuardrailViolationCode; message: string };

type OrderForGuardrails = Pick<
  Order,
  "id" | "status" | "amountPaidCents" | "shippedAt" | "cancelledAt"
> & {
  refunds?: Pick<Refund, "id">[];
};

/**
 * Hard safety checks enforced outside the LLM prompt.
 * Call before any order mutation (auto or human-approved).
 */
export function assertActionAllowed(input: {
  action: ProposedAction;
  order: OrderForGuardrails | null;
}): GuardrailResult {
  const { action, order } = input;

  if (!order) {
    return {
      ok: false,
      code: "ORDER_NOT_FOUND",
      message: "Cannot act on a missing or hallucinated order id.",
    };
  }

  if (order.id !== action.orderId) {
    return {
      ok: false,
      code: "ORDER_MISMATCH",
      message: "Action order id does not match the loaded order.",
    };
  }

  switch (action.type) {
    case "refund":
      return assertRefundAllowed(action.amountCents, order);
    case "cancel":
      return assertCancelAllowed(order);
    case "replacement":
      // Replacements are policy-escalated; still require a real order.
      return { ok: true };
    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

export function assertRefundAllowed(
  amountCents: number,
  order: OrderForGuardrails,
): GuardrailResult {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    return {
      ok: false,
      code: "INVALID_AMOUNT",
      message: "Refund amount must be a positive integer in cents.",
    };
  }

  if (amountCents > order.amountPaidCents) {
    return {
      ok: false,
      code: "AMOUNT_EXCEEDS_PAYMENT",
      message: `Refund ${amountCents} exceeds amount paid ${order.amountPaidCents}.`,
    };
  }

  if (order.refunds && order.refunds.length > 0) {
    return {
      ok: false,
      code: "ALREADY_REFUNDED",
      message: "Order already has a refund.",
    };
  }

  return { ok: true };
}

export function assertCancelAllowed(order: OrderForGuardrails): GuardrailResult {
  if (order.cancelledAt || order.status === OrderStatus.cancelled) {
    return {
      ok: false,
      code: "ALREADY_CANCELLED",
      message: "Order is already cancelled.",
    };
  }

  if (
    order.shippedAt ||
    order.status === OrderStatus.shipped ||
    order.status === OrderStatus.delivered
  ) {
    return {
      ok: false,
      code: "ALREADY_SHIPPED",
      message: "Cannot cancel an order that has already shipped.",
    };
  }

  if (
    order.status !== OrderStatus.pending &&
    order.status !== OrderStatus.processing
  ) {
    return {
      ok: false,
      code: "NOT_CANCELLABLE",
      message: `Order status "${order.status}" cannot be cancelled.`,
    };
  }

  return { ok: true };
}
