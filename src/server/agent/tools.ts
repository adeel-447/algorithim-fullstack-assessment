import { tool } from "ai";
import { z } from "zod";
import { prisma } from "@/lib/db";
import type { ProposedAction } from "@/server/policy/types";

export type AgentProposalState = {
  proposedAction: ProposedAction | null;
  escalateReason: string | null;
  notes: string[];
};

export function createAgentTools(state: AgentProposalState) {
  return {
    get_order: tool({
      description:
        "Look up an order by its human-facing order number (e.g. 1043). Use this before proposing any action.",
      inputSchema: z.object({
        orderNumber: z.number().int().positive(),
      }),
      execute: async ({ orderNumber }) => {
        const order = await prisma.order.findUnique({
          where: { orderNumber },
          include: {
            customer: true,
            refunds: true,
          },
        });

        if (!order) {
          return {
            found: false,
            orderNumber,
            message: "No order exists with that number.",
          };
        }

        return {
          found: true,
          order: {
            id: order.id,
            orderNumber: order.orderNumber,
            status: order.status,
            amountPaidCents: order.amountPaidCents,
            currency: order.currency,
            itemSummary: order.itemSummary,
            shippedAt: order.shippedAt,
            cancelledAt: order.cancelledAt,
            customer: {
              id: order.customer.id,
              name: order.customer.name,
              email: order.customer.email,
            },
            refunds: order.refunds.map((refund) => ({
              id: refund.id,
              amountCents: refund.amountCents,
              reason: refund.reason,
            })),
          },
        };
      },
    }),

    list_order_refunds: tool({
      description: "List existing refunds for an order by order number.",
      inputSchema: z.object({
        orderNumber: z.number().int().positive(),
      }),
      execute: async ({ orderNumber }) => {
        const order = await prisma.order.findUnique({
          where: { orderNumber },
          include: { refunds: true },
        });

        if (!order) {
          return { found: false, orderNumber, refunds: [] };
        }

        return {
          found: true,
          orderId: order.id,
          orderNumber: order.orderNumber,
          refunds: order.refunds,
        };
      },
    }),

    propose_refund: tool({
      description:
        "Propose a refund for an order. This does not execute the refund; it records the proposal for policy/guardrails.",
      inputSchema: z.object({
        orderNumber: z.number().int().positive(),
        amountCents: z.number().int().positive(),
        reason: z.string().min(1),
      }),
      execute: async ({ orderNumber, amountCents, reason }) => {
        const order = await prisma.order.findUnique({
          where: { orderNumber },
        });

        if (!order) {
          return { ok: false, message: "Order not found." };
        }

        state.proposedAction = {
          type: "refund",
          orderId: order.id,
          orderNumber: order.orderNumber,
          amountCents,
          reason,
        };
        state.notes.push(`Proposed refund of ${amountCents} for order ${orderNumber}.`);

        return {
          ok: true,
          proposed: state.proposedAction,
          note: "Refund proposals always require human approval.",
        };
      },
    }),

    propose_cancel: tool({
      description:
        "Propose cancelling an order. May be auto-executed later only if policy allows.",
      inputSchema: z.object({
        orderNumber: z.number().int().positive(),
        reason: z.string().min(1),
      }),
      execute: async ({ orderNumber, reason }) => {
        const order = await prisma.order.findUnique({
          where: { orderNumber },
        });

        if (!order) {
          return { ok: false, message: "Order not found." };
        }

        state.proposedAction = {
          type: "cancel",
          orderId: order.id,
          orderNumber: order.orderNumber,
          reason,
        };
        state.notes.push(`Proposed cancel for order ${orderNumber}.`);

        return {
          ok: true,
          proposed: state.proposedAction,
        };
      },
    }),

    propose_replacement: tool({
      description:
        "Propose sending a replacement for damaged/wrong items. Always requires human approval.",
      inputSchema: z.object({
        orderNumber: z.number().int().positive(),
        reason: z.string().min(1),
      }),
      execute: async ({ orderNumber, reason }) => {
        const order = await prisma.order.findUnique({
          where: { orderNumber },
        });

        if (!order) {
          return { ok: false, message: "Order not found." };
        }

        state.proposedAction = {
          type: "replacement",
          orderId: order.id,
          orderNumber: order.orderNumber,
          reason,
        };
        state.notes.push(`Proposed replacement for order ${orderNumber}.`);

        return {
          ok: true,
          proposed: state.proposedAction,
          note: "Replacements always require human approval.",
        };
      },
    }),

    escalate: tool({
      description:
        "Escalate to a human reviewer when unsure, ownership is unclear, or the case is risky.",
      inputSchema: z.object({
        reason: z.string().min(1),
      }),
      execute: async ({ reason }) => {
        state.escalateReason = reason;
        state.notes.push(`Escalation requested: ${reason}`);
        return { ok: true, escalated: true, reason };
      },
    }),
  };
}
