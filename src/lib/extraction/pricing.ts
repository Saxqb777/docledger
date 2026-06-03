import { env } from "@/lib/env";

// Prices in USD per million tokens. Verify at https://www.anthropic.com/pricing
// These are estimates used ONLY for the usage_events log; Phase 6 billing reads them.
const MODEL_PRICES: Record<string, { inputPerMTok: number; outputPerMTok: number }> = {
  "claude-haiku-4-5":             { inputPerMTok: 0.80,  outputPerMTok: 4.00  },
  "claude-haiku-4-5-20251001":    { inputPerMTok: 0.80,  outputPerMTok: 4.00  },
  "claude-sonnet-4-6":            { inputPerMTok: 3.00,  outputPerMTok: 15.00 },
  "claude-sonnet-4-6-20250514":   { inputPerMTok: 3.00,  outputPerMTok: 15.00 },
};

const FALLBACK_PRICE = { inputPerMTok: 3.00, outputPerMTok: 15.00 };

export function estimateCost(
  modelId: string,
  inputTokens: number,
  outputTokens: number,
): { costUsd: number; costAed: number } {
  const price = MODEL_PRICES[modelId] ?? FALLBACK_PRICE;
  const costUsd =
    (inputTokens / 1_000_000) * price.inputPerMTok +
    (outputTokens / 1_000_000) * price.outputPerMTok;
  const costAed = costUsd * env.USD_TO_AED;
  return { costUsd, costAed };
}
