import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertRefundAllowed } from "@/server/guardrails";

export type RefundResult =
  | {
      ok: true;
      refund: {
        id: string;
        orderId: string;
        amountCents: number;
        reason: string;
      };
    }
  | {
      ok: false;
      code:
        | "ORDER_NOT_FOUND"
        | "ALREADY_REFUNDED"
        | "AMOUNT_EXCEEDS_PAYMENT"
        | "INVALID_AMOUNT"
        | "CONFLICT";
      message: string;
    };

/**
 * Creates at most one refund per order using a DB transaction + row lock.
 * Concurrent callers: exactly one insert succeeds; others fail safely.
 * Business rules come from assertRefundAllowed (code guardrails).
 */
export async function createRefundAtomic(input: {
  orderId: string;
  amountCents: number;
  reason: string;
}): Promise<RefundResult> {
  const { orderId, amountCents, reason } = input;

  try {
    const refund = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          customerId: string;
          amountPaidCents: number;
        }>
      >`
        SELECT id, "customerId", "amountPaidCents"
        FROM "Order"
        WHERE id = ${orderId}
        FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new RefundTxError("ORDER_NOT_FOUND", "Order not found.");
      }

      const order = locked[0];
      const existing = await tx.refund.findUnique({
        where: { orderId },
      });

      const guard = assertRefundAllowed(amountCents, {
        id: order.id,
        customerId: order.customerId,
        amountPaidCents: order.amountPaidCents,
        status: "pending",
        shippedAt: null,
        cancelledAt: null,
        refunds: existing ? [{ id: existing.id }] : [],
      });

      if (!guard.ok) {
        if (
          guard.code === "INVALID_AMOUNT" ||
          guard.code === "AMOUNT_EXCEEDS_PAYMENT" ||
          guard.code === "ALREADY_REFUNDED"
        ) {
          throw new RefundTxError(guard.code, guard.message);
        }
        throw new RefundTxError("ORDER_NOT_FOUND", guard.message);
      }

      return tx.refund.create({
        data: {
          orderId,
          amountCents,
          reason,
        },
      });
    });

    return {
      ok: true,
      refund: {
        id: refund.id,
        orderId: refund.orderId,
        amountCents: refund.amountCents,
        reason: refund.reason,
      },
    };
  } catch (error) {
    if (error instanceof RefundTxError) {
      return { ok: false, code: error.code, message: error.message };
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        ok: false,
        code: "CONFLICT",
        message: "Concurrent refund rejected by unique order constraint.",
      };
    }

    throw error;
  }
}

class RefundTxError extends Error {
  constructor(
    readonly code:
      | "ORDER_NOT_FOUND"
      | "ALREADY_REFUNDED"
      | "AMOUNT_EXCEEDS_PAYMENT"
      | "INVALID_AMOUNT",
    message: string,
  ) {
    super(message);
    this.name = "RefundTxError";
  }
}
