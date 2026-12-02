import { ActionActor, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export async function writeActionLog(input: {
  supportRequestId?: string | null;
  actor: ActionActor;
  type: string;
  message: string;
  payload?: Prisma.InputJsonValue;
}) {
  return prisma.actionLog.create({
    data: {
      supportRequestId: input.supportRequestId ?? null,
      actor: input.actor,
      type: input.type,
      message: input.message,
      payload: input.payload ?? undefined,
    },
  });
}

export async function listActionLogsForRequest(supportRequestId: string) {
  return prisma.actionLog.findMany({
    where: { supportRequestId },
    orderBy: { createdAt: "asc" },
  });
}
