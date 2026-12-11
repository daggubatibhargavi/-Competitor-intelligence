import { mkdir, appendFile, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const root = join(tmpdir(), "scout-browser-watch");
export async function setLiveRun(runId?: string) {
  await mkdir(root,{recursive:true});
  await writeFile(join(root,"live-run.json"),JSON.stringify({runId:validRun(runId)?runId:null}));
}
export async function getLiveRun(): Promise<string | null> {
  try { return JSON.parse(await readFile(join(root,"live-run.json"),"utf8")).runId; } catch { return null; }
}
export function validRun(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}
export type WatchEvent = { id: string; at: string; action: string; status: string; url?: string; details?: string; screenshot?: string };
export async function createRun() {
  const id = randomUUID();
  await mkdir(join(root, id), { recursive: true });
  await writeFile(join(root, id, "events.jsonl"), "");
  return id;
}
export async function watchEvent(runId: string | undefined, event: Omit<WatchEvent, "id" | "at">) {
  if (!validRun(runId)) return;
  await appendFile(join(root, runId, "events.jsonl"), JSON.stringify({ ...event, id: randomUUID(), at: new Date().toISOString() }) + "\n");
}
export async function saveFrame(runId: string, base64: string) {
  const name = randomUUID();
  await writeFile(join(root, runId, `${name}.png`), Buffer.from(base64, "base64"));
  return `/api/browser-watch?runId=${runId}&image=${name}`;
}
export async function readEvents(runId: string): Promise<WatchEvent[]> {
  const text = await readFile(join(root, runId, "events.jsonl"), "utf8");
  return text.split("\n").filter(Boolean).flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
}
export async function readFrame(runId: string, image: string) {
  return readFile(join(root, runId, `${image}.png`));
}
