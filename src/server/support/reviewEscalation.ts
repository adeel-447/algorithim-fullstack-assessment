import {
  EscalationStatus,
  Prisma,
  SupportRequestStatus,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertActionAllowed } from "@/server/guardrails";
import type { ProposedAction } from "@/server/policy/types";

function asProposedAction(value: Prisma.JsonValue): ProposedAction | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const obj = value as Record<string, unknown>;
  if (obj.type === "refund" && typeof obj.orderId === "string") {
    return {
      type: "refund",
      orderId: obj.orderId,
      orderNumber: typeof obj.orderNumber === "number" ? obj.orderNumber : undefined,
      amountCents: Number(obj.amountCents),
      reason: String(obj.reason ?? "Approved refund"),
    };
  }
  if (obj.type === "cancel" && typeof obj.orderId === "string") {
    return {
      type: "cancel",
      orderId: obj.orderId,
      orderNumber: typeof obj.orderNumber === "number" ? obj.orderNumber : undefined,
      reason: String(obj.reason ?? "Approved cancellation"),
    };
  }
  if (obj.type === "replacement" && typeof obj.orderId === "string") {
    return {
      type: "replacement",
      orderId: obj.orderId,
      orderNumber: typeof obj.orderNumber === "number" ? obj.orderNumber : undefined,
      reason: String(obj.reason ?? "Approved replacement"),
    };
  }
  return null;
}

export async function approveEscalation(input: {
  escalationId: string;
  reviewNote?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        status: EscalationStatus;
        version: number;
        supportRequestId: string;
        orderId: string | null;
        proposedAction: Prisma.JsonValue;
      }>
    >`
      SELECT id, status, version, "supportRequestId", "orderId", "proposedAction"
      FROM "Escalation"
      WHERE id = ${input.escalationId}
      FOR UPDATE
    `;

    if (locked.length === 0) {
      return { ok: false as const, code: "NOT_FOUND", message: "Escalation not found." };
    }

    const escalation = locked[0];
    if (escalation.status !== EscalationStatus.pending) {
      return {
        ok: false as const,
        code: "ALREADY_RESOLVED",
        message: `Escalation already ${escalation.status}.`,
        status: escalation.status,
      };
    }

    const action = asProposedAction(escalation.proposedAction);
    if (!action) {
      return {
        ok: false as const,
        code: "INVALID_ACTION",
        message: "Escalation has no executable proposed action.",
      };
    }

    const supportRequest = await tx.supportRequest.findUnique({
      where: { id: escalation.supportRequestId },
      select: { customerId: true },
    });

    const order = await tx.order.findUnique({
      where: { id: action.orderId },
      include: { refunds: true },
    });

    const guard = assertActionAllowed({
      action,
      order,
      requesterCustomerId: supportRequest?.customerId ?? null,
    });
    if (!guard.ok) {
      return {
        ok: false as const,
        code: guard.code,
        message: guard.message,
      };
    }

    let execution: unknown = null;

    if (action.type === "refund") {
      const existing = await tx.refund.findUnique({
        where: { orderId: action.orderId },
      });
      if (existing) {
        return {
          ok: false as const,
          code: "ALREADY_REFUNDED",
          message: "Order already has a refund.",
        };
      }
      if (action.amountCents > (order?.amountPaidCents ?? 0)) {
        return {
          ok: false as const,
          code: "AMOUNT_EXCEEDS_PAYMENT",
          message: "Refund exceeds amount paid.",
        };
      }
      execution = await tx.refund.create({
        data: {
          orderId: action.orderId,
          amountCents: action.amountCents,
          reason: action.reason,
        },
      });
    } else if (action.type === "cancel") {
      if (
        !order ||
        order.shippedAt ||
        order.status === "shipped" ||
        order.status === "delivered" ||
        order.status === "cancelled"
      ) {
        return {
          ok: false as const,
          code: "NOT_CANCELLABLE",
          message: "Order cannot be cancelled.",
        };
      }
      execution = await tx.order.update({
        where: { id: action.orderId },
        data: {
          status: "cancelled",
          cancelledAt: new Date(),
        },
      });
    } else if (action.type === "replacement") {
      execution = await tx.replacement.create({
        data: {
          orderId: action.orderId,
          reason: action.reason,
          status: "approved",
          escalationId: escalation.id,
        },
      });
    }

    const updated = await tx.escalation.update({
      where: { id: escalation.id },
      data: {
        status: EscalationStatus.approved,
        version: { increment: 1 },
        reviewedAt: new Date(),
        reviewNote: input.reviewNote ?? null,
      },
    });

    await tx.supportRequest.update({
      where: { id: escalation.supportRequestId },
      data: {
        status: SupportRequestStatus.resolved,
        outcome: `approved_${action.type}`,
      },
    });

    await tx.actionLog.create({
      data: {
        supportRequestId: escalation.supportRequestId,
        actor: "human",
        type: "escalation_approved",
        message: `Human approved ${action.type}.`,
        payload: {
          escalationId: escalation.id,
          execution,
          reviewNote: input.reviewNote ?? null,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      ok: true as const,
      escalation: updated,
      execution,
    };
  });
}

export async function rejectEscalation(input: {
  escalationId: string;
  reviewNote?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        status: EscalationStatus;
        supportRequestId: string;
      }>
    >`
      SELECT id, status, "supportRequestId"
      FROM "Escalation"
      WHERE id = ${input.escalationId}
      FOR UPDATE
    `;

    if (locked.length === 0) {
      return { ok: false as const, code: "NOT_FOUND", message: "Escalation not found." };
    }

    const escalation = locked[0];
    if (escalation.status !== EscalationStatus.pending) {
      return {
        ok: false as const,
        code: "ALREADY_RESOLVED",
        message: `Escalation already ${escalation.status}.`,
        status: escalation.status,
      };
    }

    const updated = await tx.escalation.update({
      where: { id: escalation.id },
      data: {
        status: EscalationStatus.rejected,
        version: { increment: 1 },
        reviewedAt: new Date(),
        reviewNote: input.reviewNote ?? null,
      },
    });

    await tx.supportRequest.update({
      where: { id: escalation.supportRequestId },
      data: {
        status: SupportRequestStatus.rejected,
        outcome: "rejected",
      },
    });

    await tx.actionLog.create({
      data: {
        supportRequestId: escalation.supportRequestId,
        actor: "human",
        type: "escalation_rejected",
        message: "Human rejected the proposed action.",
        payload: {
          escalationId: escalation.id,
          reviewNote: input.reviewNote ?? null,
        },
      },
    });

    return { ok: true as const, escalation: updated };
  });
}
