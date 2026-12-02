import { generateText, stepCountIs } from "ai";
import { getGeminiModel, GEMINI_MODEL_ID } from "@/server/agent/model";
import {
  createAgentTools,
  type AgentProposalState,
} from "@/server/agent/tools";
import type { ProposedAction } from "@/server/policy/types";

const SYSTEM_PROMPT = `You are a support operations agent for an e-commerce store.

Core rule: an incorrect refund or cancellation is significantly worse than escalating too many requests.

Workflow:
1. Read the customer request.
2. Use tools to look up the relevant order before deciding.
3. Propose exactly one action with the appropriate tool (propose_refund, propose_cancel, or propose_replacement), OR call escalate when unsure.
4. Prefer escalate when ownership is unclear, the order is missing, amounts look wrong, or the request is ambiguous.

Important:
- You decide which tools to call; do not assume a fixed sequence.
- Tools that propose actions do NOT execute money-moving mutations by themselves.
- Refunds and replacements always need a human later.
- Only unshipped pending/processing cancels may be auto-executed by the system after your proposal.
`;

export type AgentToolCallRecord = {
  stepIndex: number;
  toolName: string;
  arguments: unknown;
  result: unknown;
};

export type AgentLoopResult = {
  model: string;
  text: string;
  reasoningSummary: string;
  proposedAction: ProposedAction | null;
  escalateReason: string | null;
  notes: string[];
  toolCalls: AgentToolCallRecord[];
  steps: number;
};

/**
 * Real tool-calling agent loop: the model chooses tools each step until it stops.
 */
export async function runSupportAgent(input: {
  customerMessage: string;
}): Promise<AgentLoopResult> {
  const state: AgentProposalState = {
    proposedAction: null,
    escalateReason: null,
    notes: [],
  };

  const tools = createAgentTools(state);
  const model = getGeminiModel();

  const result = await generateText({
    model,
    tools,
    stopWhen: stepCountIs(8),
    system: SYSTEM_PROMPT,
    prompt: input.customerMessage,
  });

  const toolCalls: AgentToolCallRecord[] = [];
  result.steps.forEach((step, stepIndex) => {
    for (const toolResult of step.toolResults) {
      toolCalls.push({
        stepIndex,
        toolName: toolResult.toolName,
        arguments: toolResult.input,
        result: toolResult.output,
      });
    }
  });

  const reasoningSummary =
    result.text?.trim() ||
    state.notes.join(" ") ||
    "Agent finished without a free-text summary.";

  return {
    model: GEMINI_MODEL_ID,
    text: result.text ?? "",
    reasoningSummary,
    proposedAction: state.proposedAction,
    escalateReason: state.escalateReason,
    notes: state.notes,
    toolCalls,
    steps: result.steps.length,
  };
}
