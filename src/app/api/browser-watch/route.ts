import { NextResponse } from "next/server";
import { createRun, readEvents, readFrame, validRun } from "@/lib/mcp/watch";

export async function POST() { return NextResponse.json({ runId: await createRun() }); }
export async function GET(request: Request) {
  const url = new URL(request.url);
  const runId = url.searchParams.get("runId");
  const image = url.searchParams.get("image");
  if (!validRun(runId) || (image !== null && !validRun(image))) return NextResponse.json({ error: "Invalid run." }, { status: 400 });
  try {
    if (image) return new Response(await readFrame(runId, image), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
    return NextResponse.json({ events: await readEvents(runId) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Run not found." }, { status: 404 }); }
}
