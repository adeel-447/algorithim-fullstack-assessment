import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;

  const supportRequest = await prisma.supportRequest.findUnique({
    where: { id },
    include: {
      customer: true,
      order: {
        include: { refunds: true },
      },
      agentRuns: {
        orderBy: { startedAt: "desc" },
        include: {
          toolCalls: {
            orderBy: [{ stepIndex: "asc" }, { createdAt: "asc" }],
          },
        },
      },
      escalations: {
        orderBy: { createdAt: "desc" },
      },
      actionLogs: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!supportRequest) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ supportRequest });
}
