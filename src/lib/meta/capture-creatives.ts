import type { Client } from "@modelcontextprotocol/client";
import { watchEvent } from "@/lib/mcp/watch";

export async function captureCreatives(client: Client, company: string, onCreative: (libraryId: string, data: string) => Promise<void>, runId?: string) {
  const result = await client.callTool({ name: "browser_evaluate", arguments: { function: `() => {
    const ids = Array.from(document.querySelectorAll('div,span')).filter(e => /^Library ID:\\s*\\d+$/.test(e.textContent?.trim() || '') && !Array.from(e.children).some(c => /^Library ID:\\s*\\d+$/.test(c.textContent?.trim() || '')));
    const cards = [];
    for (const label of ids) {
      const id = label.textContent.match(/\\d+/)[0];
      let node = label.parentElement;
      while(node && node !== document.body) {
        const text = node.innerText || '';
        const count = (text.match(/Library ID:/g) || []).length;
        if(count > 1) break;
        if(count === 1 && /Sponsored/i.test(text) && node.querySelector('img,video')) {
          node.setAttribute('data-scout-library-id', id);
          cards.push({ id, advertiser: node.querySelector('a[href*="facebook.com"]')?.innerText || '', height: node.getBoundingClientRect().height });
          break;
        }
        node = node.parentElement;
      }
    }
    return cards;
  }` } }, { timeout: 20000 });
  if (result.isError) throw new Error("Meta card elements could not be identified.");
  const text = Array.isArray(result.content) ? result.content.filter(item => item.type === "text").map(item => String(item.text)).join("\n") : "";
  const json = text.match(/### Result\s*\n([\s\S]*?)(?:\n###|$)/)?.[1] || text;
  const cards: {id: string; advertiser: string; height: number}[] = JSON.parse(json);
  cards.sort((a,b) => Number(b.advertiser.toLowerCase() === company.toLowerCase()) - Number(a.advertiser.toLowerCase() === company.toLowerCase()));
  for (const [index, card] of cards.slice(0, 24).entries()) {
    try {
      await watchEvent(runId, { action: `Capturing ad preview ${index + 1}/${Math.min(cards.length,24)}`, status: "running", details: `Library ID ${card.id} · ${card.advertiser || company}` });
      const screenshot = await client.callTool({ name: "browser_take_screenshot", arguments: { type: "png", scale: "css", element: `Meta ad card ${card.id}`, target: `[data-scout-library-id="${card.id}"]` } }, { timeout: 10000 });
      const image = Array.isArray(screenshot.content) ? screenshot.content.find(item => item.type === "image") : undefined;
      if (image?.type === "image") await onCreative(card.id, String(image.data));
    } catch {
      await watchEvent(runId, { action: `Ad preview unavailable for ${card.id}`, status: "warning" });
    }
  }
}
