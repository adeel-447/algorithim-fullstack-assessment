import {
  EscalationStatus,
  Prisma,
  SupportRequestStatus,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { runSupportAgent } from "@/server/agent/runAgent";
import {
  markAgentRunFailed,
  persistAgentRun,
} from "@/server/agent/persistAgentRun";
import { cancelOrderAtomic } from "@/server/actions/cancel";
import { assertActionAllowed } from "@/server/guardrails";
import { writeActionLog } from "@/server/logging/actionLog";
import { decideExecutionMode } from "@/server/policy/autoExecutePolicy";
import { GEMINI_MODEL_ID } from "@/server/agent/model";
import type { ProposedAction } from "@/server/policy/types";

export async function createAndProcessSupportRequest(input: {
  message: string;
  customerEmail?: string;
}) {
  const customer = input.customerEmail
    ? await prisma.customer.findUnique({
        where: { email: input.customerEmail },
      })
    : null;

  const supportRequest = await prisma.supportRequest.create({
    data: {
      message: input.message,
      customerId: customer?.id,
      status: SupportRequestStatus.processing,
    },
  });

  await writeActionLog({
    supportRequestId: supportRequest.id,
    actor: "customer",
    type: "request_received",
    message: input.message,
    payload: {
      customerEmail: input.customerEmail ?? null,
    },
  });

  try {
    const agentResult = await runSupportAgent({
      customerMessage: input.message,
    });

    await persistAgentRun({
      supportRequestId: supportRequest.id,
      result: agentResult,
    });

    const proposed = agentResult.proposedAction;

    if (!proposed) {
      const reason =
        agentResult.escalateReason ||
        "Agent did not propose a concrete action.";

      const escalation = await createEscalation({
        supportRequestId: supportRequest.id,
        orderId: null,
        reason,
        proposedAction: {
          type: "none",
          reason,
        },
        agentReasoning: agentResult.reasoningSummary,
      });

      await prisma.supportRequest.update({
        where: { id: supportRequest.id },
        data: {
          status: SupportRequestStatus.escalated,
          outcome: "escalated_no_proposal",
        },
      });

      return {
        supportRequestId: supportRequest.id,
        outcome: "escalated" as const,
        escalationId: escalation.id,
        agentResult,
      };
    }

    const order = await prisma.order.findUnique({
      where: { id: proposed.orderId },
      include: { refunds: true },
    });

    // Keep the original requester customerId; only attach the order link.
    if (order) {
      await prisma.supportRequest.update({
        where: { id: supportRequest.id },
        data: { orderId: order.id },
      });
    }

    const requesterCustomerId = customer?.id ?? supportRequest.customerId ?? null;

    const ownershipOrSafety = assertActionAllowed({
      action: proposed,
      order,
      requesterCustomerId,
    });

    if (
      !ownershipOrSafety.ok &&
      (ownershipOrSafety.code === "OWNERSHIP_MISMATCH" ||
        ownershipOrSafety.code === "OWNERSHIP_UNVERIFIED" ||
        ownershipOrSafety.code === "ORDER_NOT_FOUND" ||
        ownershipOrSafety.code === "ORDER_MISMATCH")
    ) {
      await writeActionLog({
        supportRequestId: supportRequest.id,
        actor: "system",
        type: "guardrail_blocked",
        message: ownershipOrSafety.message,
        payload: { code: ownershipOrSafety.code },
      });

      const escalation = await createEscalation({
        supportRequestId: supportRequest.id,
        orderId: order?.id ?? null,
        reason: `Guardrail blocked: ${ownershipOrSafety.message}`,
        proposedAction: proposed,
        agentReasoning: agentResult.reasoningSummary,
      });

      await prisma.supportRequest.update({
        where: { id: supportRequest.id },
        data: {
          status: SupportRequestStatus.escalated,
          outcome: `escalated_${ownershipOrSafety.code.toLowerCase()}`,
        },
      });

      return {
        supportRequestId: supportRequest.id,
        outcome: "escalated" as const,
        escalationId: escalation.id,
        agentResult,
      };
    }

    const policy = decideExecutionMode({ action: proposed, order });

    await writeActionLog({
      supportRequestId: supportRequest.id,
      actor: "system",
      type: "policy_decision",
      message: `${policy.mode}: ${policy.reason}`,
      payload: {
        mode: policy.mode,
        action: proposed,
      },
    });

    if (policy.mode === "human_required") {
      const escalation = await createEscalation({
        supportRequestId: supportRequest.id,
        orderId: order?.id ?? null,
        reason: agentResult.escalateReason || policy.reason,
        proposedAction: proposed,
        agentReasoning: agentResult.reasoningSummary,
      });

      await prisma.supportRequest.update({
        where: { id: supportRequest.id },
        data: {
          status: SupportRequestStatus.escalated,
          outcome: "escalated",
        },
      });

      return {
        supportRequestId: supportRequest.id,
        outcome: "escalated" as const,
        escalationId: escalation.id,
        agentResult,
      };
    }

    const guard = assertActionAllowed({
      action: proposed,
      order,
      requesterCustomerId,
    });
    if (!guard.ok) {
      const escalation = await createEscalation({
        supportRequestId: supportRequest.id,
        orderId: order?.id ?? null,
        reason: `Guardrail blocked auto-execution: ${guard.message}`,
        proposedAction: proposed,
        agentReasoning: agentResult.reasoningSummary,
      });

      await writeActionLog({
        supportRequestId: supportRequest.id,
        actor: "system",
        type: "guardrail_blocked",
        message: guard.message,
        payload: { code: guard.code },
      });

      await prisma.supportRequest.update({
        where: { id: supportRequest.id },
        data: {
          status: SupportRequestStatus.escalated,
          outcome: "escalated_guardrail",
        },
      });

      return {
        supportRequestId: supportRequest.id,
        outcome: "escalated" as const,
        escalationId: escalation.id,
        agentResult,
      };
    }

    if (proposed.type !== "cancel") {
      throw new Error("Auto path only supports cancel actions.");
    }

    const cancelResult = await cancelOrderAtomic({
      orderId: proposed.orderId,
      reason: proposed.reason,
    });

    if (!cancelResult.ok) {
      const escalation = await createEscalation({
        supportRequestId: supportRequest.id,
        orderId: order?.id ?? null,
        reason: `Auto-cancel failed: ${cancelResult.message}`,
        proposedAction: proposed,
        agentReasoning: agentResult.reasoningSummary,
      });

      await prisma.supportRequest.update({
        where: { id: supportRequest.id },
        data: {
          status: SupportRequestStatus.escalated,
          outcome: "escalated_auto_failed",
        },
      });

      return {
        supportRequestId: supportRequest.id,
        outcome: "escalated" as const,
        escalationId: escalation.id,
        agentResult,
      };
    }

    await writeActionLog({
      supportRequestId: supportRequest.id,
      actor: "system",
      type: "auto_executed",
      message: `Cancelled order ${cancelResult.order.orderNumber} automatically.`,
      payload: { order: cancelResult.order, action: proposed },
    });

    await prisma.supportRequest.update({
      where: { id: supportRequest.id },
      data: {
        status: SupportRequestStatus.auto_resolved,
        outcome: "auto_cancelled",
      },
    });

    return {
      supportRequestId: supportRequest.id,
      outcome: "auto_executed" as const,
      agentResult,
      executed: cancelResult.order,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown agent failure";

    await markAgentRunFailed({
      supportRequestId: supportRequest.id,
      model: GEMINI_MODEL_ID,
      errorMessage: message,
    });

    const escalation = await createEscalation({
      supportRequestId: supportRequest.id,
      orderId: null,
      reason: `Agent failed: ${message}`,
      proposedAction: {
        type: "none",
        reason: message,
      },
      agentReasoning: message,
    });

    await prisma.supportRequest.update({
      where: { id: supportRequest.id },
      data: {
        status: SupportRequestStatus.escalated,
        outcome: "escalated_error",
      },
    });

    return {
      supportRequestId: supportRequest.id,
      outcome: "escalated" as const,
      escalationId: escalation.id,
      error: message,
    };
  }
}

async function createEscalation(input: {
  supportRequestId: string;
  orderId: string | null;
  reason: string;
  proposedAction: ProposedAction | Record<string, unknown>;
  agentReasoning: string;
}) {
  const escalation = await prisma.escalation.create({
    data: {
      supportRequestId: input.supportRequestId,
      orderId: input.orderId,
      status: EscalationStatus.pending,
      reason: input.reason,
      proposedAction: input.proposedAction as Prisma.InputJsonValue,
      agentReasoning: input.agentReasoning,
    },
  });

  await writeActionLog({
    supportRequestId: input.supportRequestId,
    actor: "system",
    type: "escalated",
    message: input.reason,
    payload: {
      escalationId: escalation.id,
      proposedAction: input.proposedAction,
    } as Prisma.InputJsonValue,
  });

  return escalation;
}
