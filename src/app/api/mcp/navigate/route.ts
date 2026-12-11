
import { NextResponse } from "next/server";
import { connection } from "next/server";
import { runPlaywrightSession } from "@/lib/mcp/playwright";


export async function GET() {
  await connection();
  try {
    const results = await runPlaywrightSession([
      {
        name: "browser_navigate",
        arguments: {
          url: "https://example.com",
        },
      },
      {
        name: "browser_snapshot",
        arguments: {},
      },
    ]);

    return NextResponse.json({
      success: true,
      message: "Website opened and snapshot captured!",
      results,
    });
  } catch (error) {
    console.error("Playwright error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Browser operation failed",
      },
      { status: 500 }
    );
  }
}

