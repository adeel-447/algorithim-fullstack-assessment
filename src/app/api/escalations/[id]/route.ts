import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;

  const escalation = await prisma.escalation.findUnique({
    where: { id },
    include: {
      order: {
        include: {
          customer: true,
          refunds: true,
        },
      },
      supportRequest: {
        include: {
          actionLogs: {
            orderBy: { createdAt: "asc" },
          },
          agentRuns: {
            orderBy: { startedAt: "desc" },
            take: 1,
            include: {
              toolCalls: {
                orderBy: [{ stepIndex: "asc" }, { createdAt: "asc" }],
              },
            },
          },
        },
      },
    },
  });

  if (!escalation) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ escalation });
}
