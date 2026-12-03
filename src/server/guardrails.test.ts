import { describe, expect, it } from "vitest";
import {
  assertActionAllowed,
  assertCancelAllowed,
  assertOrderOwnership,
  assertRefundAllowed,
} from "@/server/guardrails";

const baseOrder = {
  id: "order_1",
  customerId: "cust_alice",
  status: "delivered" as const,
  amountPaidCents: 12999,
  shippedAt: new Date("2026-02-10T12:00:00Z"),
  cancelledAt: null,
  refunds: [] as { id: string }[],
};

describe("assertOrderOwnership", () => {
  it("rejects missing requester identity", () => {
    const result = assertOrderOwnership({
      orderCustomerId: "cust_alice",
      requesterCustomerId: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("OWNERSHIP_UNVERIFIED");
    }
  });

  it("rejects someone else's order", () => {
    const result = assertOrderOwnership({
      orderCustomerId: "cust_alice",
      requesterCustomerId: "cust_bob",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("OWNERSHIP_MISMATCH");
    }
  });

  it("allows the order owner", () => {
    const result = assertOrderOwnership({
      orderCustomerId: "cust_alice",
      requesterCustomerId: "cust_alice",
    });
    expect(result).toEqual({ ok: true });
  });
});

describe("assertRefundAllowed", () => {
  it("rejects non-positive amounts", () => {
    const result = assertRefundAllowed(0, baseOrder);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("INVALID_AMOUNT");
    }
  });

  it("rejects refunds larger than the payment", () => {
    const result = assertRefundAllowed(13000, baseOrder);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("AMOUNT_EXCEEDS_PAYMENT");
    }
  });

  it("rejects already-refunded orders", () => {
    const result = assertRefundAllowed(12999, {
      ...baseOrder,
      refunds: [{ id: "refund_1" }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("ALREADY_REFUNDED");
    }
  });

  it("allows a full refund when none exists", () => {
    expect(assertRefundAllowed(12999, baseOrder)).toEqual({ ok: true });
  });
});

describe("assertCancelAllowed", () => {
  it("rejects shipped orders", () => {
    const result = assertCancelAllowed({
      ...baseOrder,
      status: "shipped",
      shippedAt: new Date(),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("ALREADY_SHIPPED");
    }
  });

  it("rejects already cancelled orders", () => {
    const result = assertCancelAllowed({
      ...baseOrder,
      status: "cancelled",
      shippedAt: null,
      cancelledAt: new Date(),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("ALREADY_CANCELLED");
    }
  });

  it("allows pending unshipped orders", () => {
    const result = assertCancelAllowed({
      ...baseOrder,
      status: "pending",
      shippedAt: null,
    });
    expect(result).toEqual({ ok: true });
  });
});

describe("assertActionAllowed", () => {
  it("rejects hallucinated orders", () => {
    const result = assertActionAllowed({
      action: {
        type: "refund",
        orderId: "missing",
        amountCents: 100,
        reason: "test",
      },
      order: null,
      requesterCustomerId: "cust_alice",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("ORDER_NOT_FOUND");
    }
  });

  it("rejects ownership mismatch before refund rules", () => {
    const result = assertActionAllowed({
      action: {
        type: "refund",
        orderId: baseOrder.id,
        amountCents: 12999,
        reason: "test",
      },
      order: baseOrder,
      requesterCustomerId: "cust_bob",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("OWNERSHIP_MISMATCH");
    }
  });

  it("allows an owned replacement proposal", () => {
    const result = assertActionAllowed({
      action: {
        type: "replacement",
        orderId: baseOrder.id,
        reason: "damaged",
      },
      order: baseOrder,
      requesterCustomerId: "cust_alice",
    });
    expect(result).toEqual({ ok: true });
  });
});
