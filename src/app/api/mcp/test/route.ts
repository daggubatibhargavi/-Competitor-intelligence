
import { NextResponse } from "next/server";
import { connection } from "next/server";
import { runPlaywrightSession } from "@/lib/mcp/playwright";

export async function GET() {
  await connection();
  try {
    const results = await runPlaywrightSession([]);

    return NextResponse.json({
      success: true,
      message: "Playwright MCP connected successfully!",
      results,
    });
  } catch (error) {
    console.error("Playwright MCP Error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Playwright MCP connection failed.",
      },
      { status: 500 }
    );
  }
}
