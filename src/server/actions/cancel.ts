import { OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertCancelAllowed } from "@/server/guardrails";

export type CancelResult =
  | {
      ok: true;
      order: {
        id: string;
        orderNumber: number;
        status: OrderStatus;
      };
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

/**
 * Cancels an order inside a transaction with a row lock + guardrails.
 */
export async function cancelOrderAtomic(input: {
  orderId: string;
  reason: string;
}): Promise<CancelResult> {
  const { orderId, reason } = input;

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        orderNumber: number;
        status: OrderStatus;
        amountPaidCents: number;
        shippedAt: Date | null;
        cancelledAt: Date | null;
      }>
    >`
      SELECT id, "orderNumber", status, "amountPaidCents", "shippedAt", "cancelledAt"
      FROM "Order"
      WHERE id = ${orderId}
      FOR UPDATE
    `;

    if (locked.length === 0) {
      return {
        ok: false as const,
        code: "ORDER_NOT_FOUND",
        message: "Order not found.",
      };
    }

    const order = locked[0];
    const guard = assertCancelAllowed(order);
    if (!guard.ok) {
      return {
        ok: false as const,
        code: guard.code,
        message: guard.message,
      };
    }

    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.cancelled,
        cancelledAt: new Date(),
      },
    });

    // Kept for callers that persist audit logs with the cancel reason.
    void reason;

    return {
      ok: true as const,
      order: {
        id: updated.id,
        orderNumber: updated.orderNumber,
        status: updated.status,
      },
    };
  });
}
