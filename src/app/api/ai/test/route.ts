import { NextResponse } from "next/server";
import { generateWithRecovery } from "@/lib/ai/generate";

export async function POST(request: Request) {
  try {
    const { task } = await request.json();

    const response = await generateWithRecovery({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      contents: task,
    });

    return NextResponse.json({
      success: true,
      result: response.text,
    });
  } catch (error) {
    console.error(error);
    const details = error instanceof Error ? error.message : String(error);
    const timeout = /504|DEADLINE_EXCEEDED|timeout|abort/i.test(details);
    const quota = /429|RESOURCE_EXHAUSTED/i.test(details);
    return NextResponse.json(
      {
        success: false,
        error: timeout
          ? "Google Gemini exceeded its response deadline. Retry later or use another available model."
          : quota ? "Google Gemini quota is exhausted for this request." : "Google Gemini request failed.",
        details,
      },
      { status: timeout ? 504 : quota ? 429 : 502 }
    );
  }
}

