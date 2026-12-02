import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createAndProcessSupportRequest } from "@/server/support/processRequest";

export async function GET() {
  const requests = await prisma.supportRequest.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      order: true,
      customer: true,
      escalations: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      agentRuns: {
        orderBy: { startedAt: "desc" },
        take: 1,
      },
    },
  });

  return NextResponse.json({ requests });
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    message?: string;
    customerEmail?: string;
  };

  if (!body.message || !body.message.trim()) {
    return NextResponse.json(
      { error: "message is required" },
      { status: 400 },
    );
  }

  const result = await createAndProcessSupportRequest({
    message: body.message.trim(),
    customerEmail: body.customerEmail,
  });

  return NextResponse.json(result, { status: 201 });
}
