export type ProviderFailure = { code: number; reason: string; message: string; retryable: boolean };

export function providerFailure(error: unknown): ProviderFailure {
  const raw = error instanceof Error ? error.message : String(error);
  let code = Number((error as { status?: number } | null)?.status) || 0;
  let reason = "UNKNOWN";
  try {
    const parsed = JSON.parse(raw);
    code = Number(parsed.error?.code) || code;
    reason = parsed.error?.status || reason;
  } catch { /* Network errors may not contain JSON. */ }
  if (code === 429 || /RESOURCE_EXHAUSTED|quota/i.test(raw)) return { code: 429, reason: "QUOTA_EXCEEDED", message: "Google returned 429: the quota for this request is unavailable. Check this project's model and Google Search limits.", retryable: false };
  if ([408, 504].includes(code) || /DEADLINE_EXCEEDED|timeout|timed out|abort/i.test(raw)) return { code: 504, reason: "TIMEOUT", message: "Google did not respond before the request deadline.", retryable: true };
  if ([500, 502, 503].includes(code) || /UNAVAILABLE|high demand/i.test(raw)) return { code: 503, reason: "SERVICE_UNAVAILABLE", message: "Google is temporarily unable to complete the request.", retryable: true };
  if ([401, 403].includes(code) || /API_KEY_INVALID|API key not valid/i.test(raw)) return { code: 403, reason: "ACCESS_DENIED", message: "Google rejected this API key or the project does not have access. Check GEMINI_API_KEY and API permissions.", retryable: false };
  if (code === 404) return { code: 404, reason: "MODEL_NOT_FOUND", message: "The configured Gemini model is unavailable to this project. Check GEMINI_MODEL.", retryable: false };
  return { code: code || 502, reason, message: "Google could not complete the AI request. Check server logs for the provider response.", retryable: false };
}
