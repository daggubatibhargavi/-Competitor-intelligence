import { NextResponse } from "next/server";
import { runPlaywrightSession } from "@/lib/mcp/playwright";
import { competitorResearch } from "@/lib/ai/competitor-research";
import { providerFailure } from "@/lib/ai/provider-error";
import { watchEvent } from "@/lib/mcp/watch";

const DEFAULT_TARGET_URL = "https://www.hubspot.com/";

export async function POST(request: Request) {
  let runId: string | undefined;
  let stage = "input";
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || !("task" in body)) {
      return NextResponse.json(
        { success: false, error: "A research task is required." },
        { status: 400 }
      );
    }

    const task = body.task;
    runId = "runId" in body && typeof body.runId === "string" ? body.runId : undefined;
    const url =
      "url" in body && typeof body.url === "string" && body.url.trim()
        ? body.url.trim()
        : DEFAULT_TARGET_URL;

    if (typeof task !== "string" || !task.trim()) {
      return NextResponse.json(
        { success: false, error: "A non-empty research task is required." },
        { status: 400 }
      );
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(url);
    } catch {
      return NextResponse.json(
        { success: false, error: "Please provide a valid website URL." },
        { status: 400 }
      );
    }
    if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
      return NextResponse.json(
        { success: false, error: "Only HTTP and HTTPS URLs are allowed." },
        { status: 400 }
      );
    }

    stage = "browser";
    const browserResults = await runPlaywrightSession([
      { name: "browser_navigate", arguments: { url: targetUrl.toString() } },
      { name: "browser_snapshot", arguments: {} },
    ], runId);
    await watchEvent(runId, { action: "Gemini analyzing website and researching competitors", status: "running" });

    stage = "gemini";
    const prompt = `You are a competitor research analyst.

Target website: ${targetUrl.toString()}
Research request: ${task.trim()}
Target website browser data: ${JSON.stringify(browserResults).slice(0, 24000)}

Identify relevant direct and indirect competitors. For each, provide its name, official website, competing products or services, why it competes, and pricing only when known. Do not invent facts or prices. Separate verified facts from estimates and note unavailable information.`;

    const result = await competitorResearch(prompt, (action, details) => watchEvent(runId, { action, details, status: "running" }));
    const aiResponse = result.response;
    await watchEvent(runId, { action: "Competitor report ready", status: "completed", details: result.warning || "Google Search evidence was returned." });
    const groundingMetadata = aiResponse.candidates?.[0]?.groundingMetadata;
    return NextResponse.json({
      success: true,
      message: "Competitor research completed.",
      targetWebsite: targetUrl.toString(),
      report: aiResponse.text,
      model: result.model,
      liveSearchUsed: result.liveSearchUsed,
      searchFailure: result.searchFailure,
      warning: result.warning,
      searchQueries: groundingMetadata?.webSearchQueries ?? [],
      sources: groundingMetadata?.groundingChunks ?? [],
      browserData: browserResults,
    });
  } catch (error) {
    console.error("Competitor Research Error:", error);
    const failure = providerFailure(error);
    const message = stage === "gemini" ? failure.message : stage === "browser" ? "Playwright could not read the website. See browser activity for the failed action." : "Invalid research request.";
    await watchEvent(runId, { action: "Research failed", status: "error", details: `${stage}: ${message} (${failure.reason})` }).catch(() => undefined);
    return NextResponse.json(
      {
        success: false,
        error: message,
        stage,
        providerCode: stage === "gemini" ? failure.code : undefined,
        reason: stage === "gemini" ? failure.reason : undefined,
      },
      { status: stage === "gemini" ? failure.code : stage === "input" ? 400 : 502 }
    );
  }
}
