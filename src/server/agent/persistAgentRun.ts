import { AgentRunStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { AgentLoopResult } from "@/server/agent/runAgent";
import { writeActionLog } from "@/server/logging/actionLog";

export async function persistAgentRun(input: {
  supportRequestId: string;
  result: AgentLoopResult;
  status?: AgentRunStatus;
  errorMessage?: string | null;
}) {
  const {
    supportRequestId,
    result,
    status = AgentRunStatus.completed,
    errorMessage = null,
  } = input;

  const run = await prisma.agentRun.create({
    data: {
      supportRequestId,
      status,
      model: result.model,
      reasoningSummary: result.reasoningSummary,
      finalOutcome: result.proposedAction
        ? JSON.stringify(result.proposedAction)
        : result.escalateReason
          ? `escalate:${result.escalateReason}`
          : result.text || null,
      errorMessage,
      finishedAt: new Date(),
      toolCalls: {
        create: result.toolCalls.map((call) => ({
          stepIndex: call.stepIndex,
          toolName: call.toolName,
          arguments: call.arguments as Prisma.InputJsonValue,
          result: call.result as Prisma.InputJsonValue,
        })),
      },
    },
    include: {
      toolCalls: {
        orderBy: [{ stepIndex: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  await writeActionLog({
    supportRequestId,
    actor: "ai",
    type: "agent_run_completed",
    message: `Agent run finished with ${result.toolCalls.length} tool call(s).`,
    payload: {
      agentRunId: run.id,
      model: result.model,
      steps: result.steps,
      proposedAction: result.proposedAction,
      escalateReason: result.escalateReason,
    },
  });

  for (const call of result.toolCalls) {
    await writeActionLog({
      supportRequestId,
      actor: "ai",
      type: "tool_call",
      message: `Tool ${call.toolName} (step ${call.stepIndex})`,
      payload: {
        agentRunId: run.id,
        toolName: call.toolName,
        stepIndex: call.stepIndex,
        arguments: call.arguments as Prisma.InputJsonValue,
        result: call.result as Prisma.InputJsonValue,
      },
    });
  }

  return run;
}

export async function markAgentRunFailed(input: {
  supportRequestId: string;
  model: string;
  errorMessage: string;
}) {
  const run = await prisma.agentRun.create({
    data: {
      supportRequestId: input.supportRequestId,
      status: AgentRunStatus.failed,
      model: input.model,
      errorMessage: input.errorMessage,
      finishedAt: new Date(),
    },
  });

  await writeActionLog({
    supportRequestId: input.supportRequestId,
    actor: "system",
    type: "agent_run_failed",
    message: input.errorMessage,
    payload: { agentRunId: run.id },
  });

  return run;
}
