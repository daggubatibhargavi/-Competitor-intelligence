import type { Client } from "@modelcontextprotocol/client";
import { watchEvent } from "./watch";

export async function inspectPage(client: Client, runId?: string, url?: string) {
  await watchEvent(runId,{action:"Scrolling down the website and reading each visible section",status:"running",url});
  const tools = await client.listTools();
  const runner = tools.tools.find(tool=>tool.name === "browser_run_code") || tools.tools.find(tool=>tool.name === "browser_run_code_unsafe");
  if (!runner) throw new Error("The MCP server does not expose a browser page inspection tool.");
  const result = await client.callTool({name:runner.name,arguments:{code:`async (page) => {
    const sections = [];
    const primaryPage = await page.evaluate(() => ({
      title:document.title,
      heading:document.querySelector('h1')?.innerText || '',
      description:document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
      canonical:document.querySelector('link[rel="canonical"]')?.getAttribute('href') || location.href
    }));
    let reachedBottom = false;
    await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
    for(let step=0;step<18;step++) {
      const section = await page.evaluate(() => {
        const text = [...document.querySelectorAll('h1,h2,h3,p,li')].filter(element => {
          const box=element.getBoundingClientRect();
          return box.height>0 && box.bottom>0 && box.top<window.innerHeight;
        }).map(element=>element.innerText?.trim()).filter(Boolean).join('\\n').slice(0,1600);
        return {scrollY:Math.round(window.scrollY),viewportHeight:window.innerHeight,pageHeight:document.documentElement.scrollHeight,text};
      });
      sections.push(section);
      if(section.scrollY+section.viewportHeight>=section.pageHeight-8) { reachedBottom=true;break; }
      await page.mouse.wheel(0,Math.floor(section.viewportHeight*0.8));
      await page.waitForTimeout(650);
    }
    return {url:page.url(),primaryPage,sections,reachedBottom,note:reachedBottom?'Reached the bottom of this page.':'Stopped at the inspection limit; this is partial page coverage.'};
  }`}}, {timeout:25000});
  if(result.isError)throw new Error(JSON.stringify(result.content));
  await watchEvent(runId,{action:"Page scrolling inspection completed",status:"completed",url,details:"Read visible sections while scrolling. The returned evidence states whether the bottom was reached; this does not inspect every linked page."});
  return result;
}
