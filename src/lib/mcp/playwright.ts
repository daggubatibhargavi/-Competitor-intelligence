
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { withBrowserLock } from "./browser-lock";
import { saveFrame, validRun, watchEvent, setLiveRun } from "./watch";
import { captureCreatives } from "@/lib/meta/capture-creatives";
import { inspectPage } from "./inspect-page";

const PLAYWRIGHT_MCP_URL =
  process.env.PLAYWRIGHT_MCP_URL || "http://localhost:8931/mcp";

export async function runPlaywrightSession(
  tasks: {
    name: string;
    arguments: Record<string, unknown>;
  }[],
  runId?: string,
  creativeCapture?: { company: string; onCreative: (id: string, data: string) => Promise<void> }
) {
  if (runId && !validRun(runId)) throw new Error("Invalid browser watch run.");
  await watchEvent(runId, { action: "Waiting for the shared Playwright browser", status: "queued" });
  return withBrowserLock(async () => {
  await setLiveRun(runId);
  const client = new Client({
    name: "competitor-research",
    version: "1.0.0",
  });

  const transport = new StreamableHTTPClientTransport(
    new URL(PLAYWRIGHT_MCP_URL)
  );

  try {
    await watchEvent(runId, { action: "Connecting to Playwright", status: "running" });
    await client.connect(transport);

    const results = [];

    let currentUrl: string | undefined;
    for (const task of tasks) {
      if (task.name === "browser_navigate") currentUrl = String(task.arguments.url);
      const action = task.name === "browser_navigate" ? "Opening website" : task.name === "browser_snapshot" ? "Reading page content" : task.name === "browser_wait_for" ? "Waiting for page results" : task.name;
      await watchEvent(runId, { action, status: "running", url: currentUrl });
      const result = task.name === "scout_inspect_page" ? await inspectPage(client,runId,currentUrl) : await client.callTool({
        name: task.name,
        arguments: task.arguments,
      }, { timeout: 30000 });
      if (result.isError) throw new Error(JSON.stringify(result.content));
      const content = Array.isArray(result.content) ? result.content : [];
      const text = content.map(item => item.type === "text" ? String(item.text) : "").join("\n");
      currentUrl = text.match(/Page URL:\s*(https?:\/\/[^\s]+)/)?.[1] ?? currentUrl;
      await watchEvent(runId, { action, status: "completed", url: currentUrl, details: text.slice(0, 15000) });
      if (runId) {
        try {
          const frame = await client.callTool({ name: "browser_take_screenshot", arguments: { type: "png" } }, { timeout: 15000 });
          const images = Array.isArray(frame.content) ? frame.content : [];
          const image = images.find(item => item.type === "image");
          if (image?.type === "image") {
            const screenshot = await saveFrame(runId, String(image.data));
            await watchEvent(runId, { action: "Browser screenshot captured", status: "completed", url: currentUrl, screenshot });
          } else await watchEvent(runId, { action: "Screenshot unavailable", status: "warning", url: currentUrl, details: "MCP did not return an inline image. Page evidence is still available." });
        } catch (error) { await watchEvent(runId, { action: "Screenshot unavailable", status: "warning", details: String(error), url: currentUrl }); }
      }

      results.push({
        tool: task.name,
        result,
      });
    }

    if (creativeCapture) {
      try { await captureCreatives(client, creativeCapture.company, creativeCapture.onCreative, runId); }
      catch (error) { await watchEvent(runId, { action: "Ad creative capture unavailable", status: "warning", details: String(error) }); }
    }
    return results;
  } catch (error) {
    await watchEvent(runId, { action: "Browser operation failed", status: "error", details: error instanceof Error ? error.message : String(error) });
    throw error;
  } finally {
    await client.close();
  }
  });
}
