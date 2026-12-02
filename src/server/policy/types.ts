export type ProposedActionType = "refund" | "cancel" | "replacement";

export type ProposedAction =
  | {
      type: "refund";
      orderId: string;
      orderNumber?: number;
      amountCents: number;
      reason: string;
    }
  | {
      type: "cancel";
      orderId: string;
      orderNumber?: number;
      reason: string;
    }
  | {
      type: "replacement";
      orderId: string;
      orderNumber?: number;
      reason: string;
    };

export type PolicyDecision =
  | {
      mode: "auto";
      action: Extract<ProposedAction, { type: "cancel" }>;
      reason: string;
    }
  | {
      mode: "human_required";
      action: ProposedAction;
      reason: string;
    };
