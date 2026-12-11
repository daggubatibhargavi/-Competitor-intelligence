import { readEvents, readFrame, validRun } from "@/lib/mcp/watch";
import { validateAdImage } from "./ad-image";
import { loadCaptureImage } from "./store";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
export async function websiteVisual(runId?: string) {
  if(!validRun(runId))return undefined;
  try {
    const event=(await readEvents(runId)).find(e=>e.screenshot);
    const id=event?.screenshot&&new URL(event.screenshot,"http://localhost").searchParams.get("image");
    if(validRun(id))return validateAdImage(await readFrame(runId,id),"image/png");
  }catch{}
}
export async function storedVisual(reference?: string) {
  if(!reference)return undefined;
  try{
    const url=new URL(reference,"http://localhost");const id=url.searchParams.get("image");
    if(!validRun(id))return undefined;
    if(url.pathname==="/api/ads")return validateAdImage(await loadCaptureImage(id),"image/png");
    if(url.pathname==="/api/relationships"){
      const format=url.searchParams.get("format")||"png";
      if(!["png","jpeg","webp"].includes(format))return undefined;
      return validateAdImage(await readFile(join(process.cwd(),".data","relationships",`${id}.${format}`)),`image/${format}`);
    }
  }catch{}
}
