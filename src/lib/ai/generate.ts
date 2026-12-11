import type { GenerateContentParameters, GenerateContentResponse } from "@google/genai";
import { gemini } from "./gemini";
import { providerFailure } from "./provider-error";

const state = globalThis as typeof globalThis & { scoutOverloadedModels?: Map<string, number> };
const overloaded = state.scoutOverloadedModels ??= new Map<string, number>();
type Generate = (parameters: GenerateContentParameters) => Promise<GenerateContentResponse>;

// Share recovery across image reading, comparisons, scoring, chat and research.
export async function generateWithRecovery(parameters: GenerateContentParameters, send: Generate = p => gemini.models.generateContent(p)) {
  const primary = parameters.model;
  const fallback = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.1-flash-lite";
  const deadline = Date.now() + 55000;
  const models = (overloaded.get(primary) || 0) > Date.now() && fallback !== primary
    ? [fallback]
    : [...new Set([primary, fallback])];
  let lastError: unknown;
  for(const model of models) {
    for(let attempt = 0; attempt < 2; attempt++) {
      const remaining = deadline - Date.now();
      if(remaining < 1000) break;
      try {
        const result = await send({ ...parameters, model, config: { ...parameters.config, httpOptions: { ...parameters.config?.httpOptions, timeout: Math.min(parameters.config?.httpOptions?.timeout || 25000, remaining), retryOptions: { attempts: 1 } } } });
        overloaded.delete(model);
        return result;
      } catch(error) {
        lastError = error;
        const failure = providerFailure(error);
        if(!failure.retryable) throw error;
        if(failure.code === 503) overloaded.set(model, Date.now()+60000);
        if(attempt || failure.code === 504) break;
        await new Promise(resolve=>setTimeout(resolve,750));
      }
    }
  }
  throw lastError || new Error("Gemini recovery deadline exceeded. Retry the request.");
}
