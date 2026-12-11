import { NextResponse } from "next/server";
import { runPlaywrightSession } from "@/lib/mcp/playwright";
import { watchEvent } from "@/lib/mcp/watch";
import { validRun } from "@/lib/mcp/watch";
import { parseMetaAds } from "@/lib/meta/parse";
import { saveCreative, saveCapture, listCaptures, loadCapture, loadCaptureImage } from "@/lib/meta/store";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("capture");
  const image = params.get("image");
  if ((id && !validRun(id)) || (image && !validRun(image))) return NextResponse.json({ error: "Invalid capture ID." }, { status: 400 });
  try {
    if (image) return new Response(await loadCaptureImage(image), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=86400" } });
    if (id) return NextResponse.json(await loadCapture(id), { headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({ captures: await listCaptures() }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Saved capture not found." }, { status: 404 }); }
}

export async function POST(request: Request) {
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  const company = typeof body.company === "string" ? body.company.trim() : "";
  const country = typeof body.country === "string" ? body.country.toUpperCase() : "ALL";
  if (!company || company.length > 120 || !["ALL", "US", "IN", "GB", "CA", "AU"].includes(country)) {
    return NextResponse.json({ error: "Provide a company and supported country." }, { status: 400 });
  }
  const url = new URL("https://www.facebook.com/ads/library/");
  url.search = new URLSearchParams({ active_status: "active", ad_type: "all", country, q: company, search_type: "keyword_unordered", media_type: "all" }).toString();
  try {
    const creatives = new Map<string, string>();
    const results = await runPlaywrightSession([
      { name: "browser_navigate", arguments: { url: url.toString() } },
      { name: "browser_wait_for", arguments: { time: 4 } },
      { name: "browser_snapshot", arguments: {} },
    ], body.runId, { company, onCreative: async (id, data) => { creatives.set(id, await saveCreative(data)); } });
    const snapshot = results[results.length - 1].result;
    const content = snapshot.content;
    const text = Array.isArray(content) ? content.map(item => item.type === "text" ? String(item.text) : "").join("\n") : "";
    const blocked = /log in to continue|you must log in|temporarily blocked|access denied|captcha|security check|not available right now/i.test(text);
    const empty = /no ads found|no results|didn.t find any|no ads match/i.test(text);
    const hasAds = /library id|started running|see ad details|see summary details/i.test(text);
    const advertiserPages = [...new Set([...text.matchAll(/\/url:\s*(https:\/\/(?:www\.)?facebook\.com\/[^\s]+)/g)].map(match => match[1]).filter(link => !link.includes("/ads/library") && !link.includes("/help") && !link.includes("/privacy")))].slice(0, 15);
    const destinationDomains = [...new Set([...text.matchAll(/https:\/\/l\.facebook\.com\/l\.php\?[^\s]+/g)].flatMap(match => { try { const destination = new URL(match[0]).searchParams.get("u"); return destination ? [new URL(destination).hostname] : []; } catch { return []; } }))];
    await watchEvent(body.runId, { action: `Meta search results for ${company}`, status: blocked ? "warning" : "completed", url: url.toString(), details: `Advertiser identity: not verified (keyword search).\nDetected advertiser pages: ${advertiserPages.join(", ") || "None extracted"}\nAd destination domains: ${destinationDomains.join(", ") || "None extracted"}` });
    const capture = await saveCapture({ company, url: url.toString(), country, status: blocked ? "restricted" : empty ? "empty" : hasAds ? "captured" : "unconfirmed", identityStatus: "unverified-keyword-search", advertiserPages, destinationDomains, capturedAt: new Date().toISOString(), evidence: text, ads: parseMetaAds(text).map(ad => ({ ...ad, creative: creatives.get(ad.libraryId) })), note: "Keyword matches may include unrelated advertisers. Confirm page identity in Meta Ad Library. Ad spend, conversions and ROAS are not inferred." }, body.runId);
    await watchEvent(body.runId, { action: `Saved ${capture.ads.length} captured ad records for ${company}`, status: "completed", details: `Capture ${capture.id}. Only ads present in the captured page are stored.` });
    return NextResponse.json(capture);
  } catch (error) {
    return NextResponse.json({ company, url: url.toString(), status: "error", error: error instanceof Error ? error.message : "Meta search failed." }, { status: 502 });
  }
}
