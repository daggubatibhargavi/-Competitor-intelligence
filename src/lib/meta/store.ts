import { mkdir, readFile, readdir, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { readEvents, readFrame, validRun } from "@/lib/mcp/watch";
import type { AdCapture, CaptureSummary } from "./types";

const root = join(process.cwd(), ".data", "meta-ads");
export async function saveCreative(base64: string) {
  await mkdir(root, { recursive: true });
  const id = randomUUID();
  await writeFile(join(root, `${id}.png`), Buffer.from(base64, "base64"));
  return `/api/ads?image=${id}`;
}
export async function saveCapture(data: Omit<AdCapture, "id" | "screenshot">, runId?: string): Promise<AdCapture> {
  await mkdir(root, { recursive: true });
  const id = randomUUID();
  let screenshot: string | undefined;
  if (validRun(runId)) {
    try {
      const events = await readEvents(runId);
      const latest = [...events].reverse().find(event => {
        if (!event.screenshot || !event.url) return false;
        try {
          const source = new URL(event.url);
          return source.hostname.endsWith("facebook.com") && source.searchParams.get("q") === data.company && source.searchParams.get("country") === data.country;
        } catch { return false; }
      });
      const imageId = latest?.screenshot && new URL(latest.screenshot, "http://localhost").searchParams.get("image");
      if (validRun(imageId)) {
        await writeFile(join(root, `${id}.png`), await readFrame(runId, imageId));
        screenshot = `/api/ads?image=${id}`;
      }
    } catch { /* Saving text evidence does not depend on a screenshot. */ }
  }
  const capture: AdCapture = { ...data, id, screenshot };
  const pending = join(root, `${id}.pending`);
  await writeFile(pending, JSON.stringify(capture));
  await rename(pending, join(root, `${id}.json`));
  return capture;
}
export async function listCaptures(): Promise<CaptureSummary[]> {
  await mkdir(root, { recursive: true });
  const files = (await readdir(root)).filter(file => file.endsWith(".json"));
  const records = await Promise.all(files.map(async (file): Promise<CaptureSummary | null> => {
    try {
      const data: AdCapture = JSON.parse(await readFile(join(root, file), "utf8"));
      return { id: data.id, company: data.company, country: data.country, status: data.status, capturedAt: data.capturedAt, adCount: data.ads.length, screenshot: data.screenshot };
    } catch { return null; }
  }));
  return records.filter((record): record is CaptureSummary => record !== null).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
}
export async function loadCapture(id: string): Promise<AdCapture> {
  if (!validRun(id)) throw new Error("Invalid capture ID");
  return JSON.parse(await readFile(join(root, `${id}.json`), "utf8"));
}
export async function loadCaptureImage(id: string) {
  if (!validRun(id)) throw new Error("Invalid capture ID");
  return readFile(join(root, `${id}.png`));
}
