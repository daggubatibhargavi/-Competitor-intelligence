import { NextResponse } from "next/server";
import { runPlaywrightSession } from "@/lib/mcp/playwright";
import { loadCapture, loadCaptureImage, saveCreative } from "@/lib/meta/store";
import { websiteVisual } from "@/lib/meta/website-visual";
import { analyzeAdRelationships } from "@/lib/meta/relationship";
import { validateAdImage, readAdImage, type AdImage } from "@/lib/meta/ad-image";
import { validRun, watchEvent } from "@/lib/mcp/watch";
import { mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { MetaAd } from "@/lib/meta/types";
import { providerFailure } from "@/lib/ai/provider-error";

const root = join(process.cwd(), ".data", "relationships");
const formats = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" } as const;
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const image = params.get("image"), format = params.get("format") || "png";
  if (image) {
    if (!validRun(image) || !(format in formats)) return NextResponse.json({error:"Invalid image."},{status:400});
    try { return new Response(await readFile(join(root,`${image}.${format}`)),{headers:{"Content-Type":formats[format as keyof typeof formats],"Cache-Control":"private, max-age=86400"}}); }
    catch { return NextResponse.json({error:"Image not found."},{status:404}); }
  }
  await mkdir(root, { recursive: true });
  const files = (await readdir(root)).filter(f => f.endsWith(".json"));
  const reports = await Promise.all(files.map(async file => { try { return JSON.parse(await readFile(join(root,file), "utf8")); } catch { return null; } }));
  return NextResponse.json({ reports: reports.filter(Boolean).sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0,50) }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: Request) {
  let runId: string | undefined;
  try {
    const multipart = request.headers.get("content-type")?.includes("multipart/form-data");
    const body = multipart ? Object.fromEntries((await request.formData()).entries()) : await request.json();
    runId = typeof body.runId === "string" ? body.runId : undefined;
    let website: URL;
    try { website = new URL(body.website); if (!["http:","https:"].includes(website.protocol)) throw new Error(); }
    catch { return NextResponse.json({ error: "Enter a valid HTTP or HTTPS website URL." }, { status: 400 }); }
    let ad: MetaAd;
    let image: AdImage | undefined;
    let imageWarning: string | undefined;
    if (body.captureId) {
      const capture = await loadCapture(body.captureId);
      const found = capture.ads.find(item => item.libraryId === body.libraryId);
      if (!found) return NextResponse.json({ error: "Select one saved ad to compare." }, { status: 400 });
      ad = { ...found };
      if (ad.creative) {
        const url = new URL(ad.creative,"http://localhost");
        const id = url.searchParams.get("image");
        if (url.pathname === "/api/ads" && validRun(id)) {
          try { image = validateAdImage(await loadCaptureImage(id),"image/png"); }
          catch { imageWarning = "Saved ad screenshot could not be read. Analysis uses the captured ad evidence only."; }
        }
      }
      if (!image) imageWarning ||= "This saved ad has no readable visual preview; only its captured ad evidence can be compared.";
    } else {
      const file = body.screenshot;
      if (!(file instanceof File)) return NextResponse.json({error:"Upload an ad screenshot or select a saved ad."},{status:400});
      if (!file.size || file.size > 6 * 1024 * 1024) return NextResponse.json({error:"Upload an image smaller than 6 MB."},{status:400});
      try { image = validateAdImage(new Uint8Array(await file.arrayBuffer()),file.type); }
      catch(error) { return NextResponse.json({error:error instanceof Error?error.message:"Invalid image."},{status:400}); }
      const id = randomUUID(), format = image.mimeType.split("/")[1];
      await mkdir(root,{recursive:true});
      await writeFile(join(root,`${id}.${format}`),Buffer.from(image.data,"base64"),{flag:"wx"});
      ad = { libraryId:"uploaded-screenshot",advertiser:"Uploaded ad screenshot",copy:"",adUrl:"",evidence:"",creative:`/api/relationships?image=${id}&format=${format}` };
    }
    if (image) {
      await watchEvent(runId,{action:"Gemini reading the ad screenshot",status:"running"});
      const observations = await readAdImage(image);
      ad = { ...ad, advertiser: observations.advertiser || ad.advertiser, copy: observations.text || ad.copy, imageDescription: observations.visualDescription, evidence: JSON.stringify(observations) };
      imageWarning = [imageWarning,observations.uncertainty].filter(Boolean).join(" ") || undefined;
    }
    await watchEvent(runId, { action: "Reading target website for the ad comparison", status: "running", url: website.toString() });
    const browser = await runPlaywrightSession([{ name: "browser_navigate", arguments: { url: website.toString() } }, { name: "scout_inspect_page", arguments: {} }], runId);
    const snapshot = browser.find(item => item.tool === "scout_inspect_page")?.result.content;
    const evidence = Array.isArray(snapshot) ? snapshot.filter(item => item.type === "text").map(item => String(item.text)).join("\n").slice(0,18000) : "";
    await watchEvent(runId, { action: "Comparing the website and the ad image", status: "running" });
    const pageImage = await websiteVisual(runId);
    const savedWebsiteVisual = pageImage ? await saveCreative(pageImage.data) : undefined;
    const result = await analyzeAdRelationships([ad], website.toString(), evidence, image, pageImage);
    const report = { id: randomUUID(), createdAt: new Date().toISOString(), website: website.toString(), ad: result.ads[0], warning: [imageWarning,result.warning].filter(Boolean).join(" ") || undefined, websiteEvidence: evidence, websiteVisual: savedWebsiteVisual, runId, imageAnalyzed: Boolean(image) };
    await mkdir(root, { recursive: true });
    await writeFile(join(root,`${report.id}.json`),JSON.stringify(report),{ flag: "wx" });
    await watchEvent(runId, { action: "Website–ad comparison ready", status: "completed", details: report.ad.relationship.reason });
    return NextResponse.json(report);
  } catch(error) {
    await watchEvent(runId, { action: "Website–ad comparison failed", status: "error", details: error instanceof Error ? error.message : "Comparison failed" }).catch(()=>undefined);
    const failure = providerFailure(error);
    return NextResponse.json({ error: failure.retryable ? "Google is still overloaded after retrying the primary and fallback models. Your saved ads are preserved; please retry shortly." : failure.message, reason: failure.reason }, { status: failure.retryable ? 503 : failure.code });
  }
}
