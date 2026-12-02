import { OrderStatus, type Order } from "@prisma/client";
import type { PolicyDecision, ProposedAction } from "./types";

/**
 * Authoritative auto-vs-human boundary.
 * Enforced in application code — prompts may guide the LLM but cannot override this.
 *
 * Auto-allowed:
 * - Cancel only when order is pending/processing and not shipped.
 *
 * Always human:
 * - Refunds
 * - Replacements
 * - Anything ambiguous or unsafe
 */
export function decideExecutionMode(input: {
  action: ProposedAction;
  order: Pick<Order, "id" | "status" | "shippedAt" | "cancelledAt"> | null;
}): PolicyDecision {
  const { action, order } = input;

  if (!order) {
    return {
      mode: "human_required",
      action,
      reason: "Order not found; human must verify before any mutation.",
    };
  }

  if (order.id !== action.orderId) {
    return {
      mode: "human_required",
      action,
      reason: "Proposed action order id does not match loaded order.",
    };
  }

  switch (action.type) {
    case "refund":
      return {
        mode: "human_required",
        action,
        reason: "Refunds always require human approval.",
      };

    case "replacement":
      return {
        mode: "human_required",
        action,
        reason: "Replacements always require human approval.",
      };

    case "cancel": {
      if (order.cancelledAt || order.status === OrderStatus.cancelled) {
        return {
          mode: "human_required",
          action,
          reason: "Order is already cancelled; human should review the request.",
        };
      }

      if (order.shippedAt || order.status === OrderStatus.shipped || order.status === OrderStatus.delivered) {
        return {
          mode: "human_required",
          action,
          reason: "Shipped or delivered orders cannot be auto-cancelled.",
        };
      }

      const cancellable =
        order.status === OrderStatus.pending ||
        order.status === OrderStatus.processing;

      if (!cancellable) {
        return {
          mode: "human_required",
          action,
          reason: `Order status "${order.status}" is not eligible for automatic cancellation.`,
        };
      }

      return {
        mode: "auto",
        action,
        reason:
          "Order is unshipped and pending/processing; cancellation may execute automatically.",
      };
    }

    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

export const AUTO_EXECUTE_POLICY_SUMMARY = {
  auto: ["cancel_unshipped_pending_or_processing"],
  humanRequired: ["refund", "replacement", "cancel_shipped_or_ambiguous"],
} as const;
