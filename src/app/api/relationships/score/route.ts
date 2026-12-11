import { NextResponse } from "next/server";
import { readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { validRun } from "@/lib/mcp/watch";
import { analyzeAdRelationships } from "@/lib/meta/relationship";
import { storedVisual, websiteVisual } from "@/lib/meta/website-visual";
import { saveCreative } from "@/lib/meta/store";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if(!validRun(body.id)) return NextResponse.json({error:"Invalid comparison ID."},{status:400});
    const path = join(process.cwd(),".data","relationships",`${body.id}.json`);
    const report = JSON.parse(await readFile(path,"utf8"));
    if(typeof report.ad?.relationship?.score === "number" && report.ad.relationship.scoreVersion === "match-v3") return NextResponse.json(report);
    const image = await storedVisual(report.ad?.creative);
    const pageImage = await storedVisual(report.websiteVisual) || await websiteVisual(report.runId);
    const analyzed = await analyzeAdRelationships([report.ad],report.website,report.websiteEvidence || "",image,pageImage);
    if(typeof analyzed.ads[0].relationship.score !== "number") return NextResponse.json({error:analyzed.warning || "A numeric score cannot be supported by the saved evidence. Run a new comparison with a clear ad image and readable website."},{status:422});
    const updated = {...report,ad:analyzed.ads[0],websiteVisual:report.websiteVisual || (pageImage ? await saveCreative(pageImage.data) : undefined)};
    const pending = `${path}.${randomUUID()}.pending`;
    await writeFile(pending,JSON.stringify(updated));await rename(pending,path);
    return NextResponse.json(updated);
  } catch { return NextResponse.json({error:"Could not calculate the saved comparison's score. Please retry."},{status:502}); }
}
