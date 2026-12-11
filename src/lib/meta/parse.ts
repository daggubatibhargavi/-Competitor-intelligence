import type { MetaAd } from "./types";

export function parseMetaAds(snapshot: string): MetaAd[] {
  const starts = [...snapshot.matchAll(/Library ID:\s*(\d+)/g)];
  const ads: MetaAd[] = [];
  for (const [index, match] of starts.entries()) {
    const evidence = snapshot.slice(match.index, starts[index + 1]?.index ?? snapshot.length);
    const advertiser = evidence.match(/- link "([^"]+)"[^\n]*\n\s*- \/url:\s*(https:\/\/(?:www\.)?facebook\.com\/[^\s]+)/);
    const buttons = [...evidence.matchAll(/- button "((?:\\.|[^"\\])*)"/g)].map(m => m[1].replace(/\\"/g, '"'));
    const callToAction = buttons.find(b => /^(shop now|learn more|sign up|contact us|send message|book now|apply now|download|get offer|subscribe)$/i.test(b));
    const copy = buttons.filter(b => b.length >= 20 && !/^(open drop-down|see ad details|see summary details|play video|pause|mute|unmute|enter full-screen|exit full-screen|enter fullscreen|exit fullscreen|playback|video player|volume|seek)/i.test(b) && b !== callToAction).sort((a, b) => b.length - a.length)[0] || "";
    const redirected = evidence.match(/https:\/\/l\.facebook\.com\/l\.php\?[^\s]+/);
    let destinationUrl: string | undefined;
    if (redirected) { try { const candidate = new URL(redirected[0]).searchParams.get("u"); if (candidate && ["http:", "https:"].includes(new URL(candidate).protocol)) destinationUrl = candidate; } catch { /* Preserve evidence when a link cannot be decoded. */ } }
    ads.push({ libraryId: match[1], advertiser: advertiser?.[1] || "Advertiser not captured", advertiserUrl: advertiser?.[2], adUrl: `https://www.facebook.com/ads/library/?id=${match[1]}`, copy, startedRunning: evidence.match(/Started running on ([^\r\n]+)/)?.[1], destinationUrl, callToAction, evidence: evidence.slice(0, 20000) });
  }
  return [...new Map(ads.map(ad => [ad.libraryId, ad])).values()];
}
