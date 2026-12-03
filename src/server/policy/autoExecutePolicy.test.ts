import { describe, expect, it } from "vitest";
import { decideExecutionMode } from "@/server/policy/autoExecutePolicy";

const pendingOrder = {
  id: "order_pending",
  status: "pending" as const,
  shippedAt: null,
  cancelledAt: null,
};

const shippedOrder = {
  id: "order_shipped",
  status: "shipped" as const,
  shippedAt: new Date("2026-02-28T09:30:00Z"),
  cancelledAt: null,
};

describe("decideExecutionMode", () => {
  it("always requires humans for refunds", () => {
    const decision = decideExecutionMode({
      action: {
        type: "refund",
        orderId: pendingOrder.id,
        amountCents: 4599,
        reason: "customer request",
      },
      order: pendingOrder,
    });
    expect(decision.mode).toBe("human_required");
  });

  it("always requires humans for replacements", () => {
    const decision = decideExecutionMode({
      action: {
        type: "replacement",
        orderId: pendingOrder.id,
        reason: "damaged",
      },
      order: pendingOrder,
    });
    expect(decision.mode).toBe("human_required");
  });

  it("auto-allows cancel for unshipped pending orders", () => {
    const decision = decideExecutionMode({
      action: {
        type: "cancel",
        orderId: pendingOrder.id,
        reason: "not shipped",
      },
      order: pendingOrder,
    });
    expect(decision.mode).toBe("auto");
  });

  it("requires humans to cancel shipped orders", () => {
    const decision = decideExecutionMode({
      action: {
        type: "cancel",
        orderId: shippedOrder.id,
        reason: "changed mind",
      },
      order: shippedOrder,
    });
    expect(decision.mode).toBe("human_required");
  });

  it("requires humans when the order is missing", () => {
    const decision = decideExecutionMode({
      action: {
        type: "cancel",
        orderId: "missing",
        reason: "test",
      },
      order: null,
    });
    expect(decision.mode).toBe("human_required");
  });
});
