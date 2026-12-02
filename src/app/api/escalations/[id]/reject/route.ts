import { NextResponse } from "next/server";
import { rejectEscalation } from "@/server/support/reviewEscalation";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    reviewNote?: string;
  };

  const result = await rejectEscalation({
    escalationId: id,
    reviewNote: body.reviewNote,
  });

  if (!result.ok) {
    const status = result.code === "NOT_FOUND" ? 404 : 409;
    return NextResponse.json(result, { status });
  }

  return NextResponse.json(result);
}
