"use client";
/* eslint-disable @next/next/no-img-element -- Render original local screenshot evidence without image transformation. */
import { useEffect, useState } from "react";
import type { AdCapture, CaptureSummary, MetaAd } from "@/lib/meta/types";

export function AdCards({ ads, company }: { ads: MetaAd[]; company?: string }) {
  const [expanded, setExpanded] = useState(false);
  const advertisers = [...new Set(ads.map(ad => ad.advertiser))];
  const [advertiser, setAdvertiser] = useState(() => advertisers.find(name => name.toLowerCase() === company?.toLowerCase()) || "");
  const filtered = advertiser ? ads.filter(ad => ad.advertiser === advertiser) : ads;
  if (!ads.length) return <p className="notice">No individual ad records were captured. This does not establish that the advertiser has no ads.</p>;
  return <div className="stored-ad-grid"><label className="advertiser-filter">Advertiser shown in Meta<select aria-label="Filter captured ads by advertiser" value={advertiser} onChange={e => { setAdvertiser(e.target.value); setExpanded(false); }}><option value="">All advertisers ({ads.length} ads)</option>{advertisers.map(name => <option key={name} value={name}>{name} ({ads.filter(ad => ad.advertiser === name).length})</option>)}</select></label><p className="muted">Showing {filtered.length} captured ads. A matching name is not proof of company identity.</p>{(expanded ? filtered : filtered.slice(0, 4)).map(ad => <article className="stored-ad" key={ad.libraryId}>
    <div className="stored-ad-top"><div className="advertiser-monogram">{ad.advertiser.slice(0, 1)}</div><div><h4>{ad.advertiser}</h4><span>Captured Meta ad · identity unverified</span></div></div>
    {ad.creative && <a href={ad.creative} target="_blank" rel="noreferrer"><img className="ad-creative-preview" src={ad.creative} alt={`Captured Meta ad creative from ${ad.advertiser}, library ID ${ad.libraryId}`}/></a>}
    {!ad.creative && <p className="muted">Visual preview not captured. Run a new search to capture ad previews.</p>}
    <p className="ad-library-id">Library ID {ad.libraryId}</p>
    {ad.startedRunning && <p className="muted">Started running {ad.startedRunning}</p>}
    <p className="ad-copy">{ad.copy || "Ad copy was not exposed in the captured page."}</p>
    {ad.callToAction && <span className="ad-cta">{ad.callToAction}</span>}
    <div className="ad-actions"><a href={ad.adUrl} target="_blank" rel="noreferrer">View this ad ↗</a>{ad.destinationUrl && <a href={ad.destinationUrl} target="_blank" rel="noreferrer">Landing page ↗</a>}{ad.advertiserUrl && <a href={ad.advertiserUrl} target="_blank" rel="noreferrer">Advertiser ↗</a>}</div>
    <details><summary>Original ad evidence</summary><pre>{ad.evidence}</pre></details>
  </article>)}{filtered.length > 4 && <button className="secondary" onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer ads" : `Show all ${filtered.length} captured ads`}</button>}</div>;
}

export default function SavedAdLibrary({ refreshKey }: { refreshKey: string }) {
  const [captures, setCaptures] = useState<CaptureSummary[]>([]);
  const [selected, setSelected] = useState("");
  const [capture, setCapture] = useState<AdCapture | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/ads", { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load saved searches");
        setCaptures(data.captures); setSelected(previous => previous || data.captures[0]?.id || ""); setError("");
      } catch(e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load saved ads"); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [refreshKey]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    async function load() {
      setDetailLoading(true);
      try {
        const response = await fetch(`/api/ads?capture=${encodeURIComponent(selected)}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load saved capture");
        setCapture(data); setError("");
      } catch(e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load saved capture"); }
      finally { if (!controller.signal.aborted) setDetailLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [selected]);
  const filtered = captures.filter(c => `${c.company} ${c.country}`.toLowerCase().includes(filter.toLowerCase()));
  return <section className="panel saved-library" aria-label="Saved competitor ads"><div className="panel-title"><span className="step">03</span><h2>Saved competitor ads</h2><span className="saved-count">{captures.length} searches</span></div><p className="muted">Stored on this computer. Reopen captured ads and evidence without searching Meta again.</p><input aria-label="Filter saved ad searches" placeholder="Filter by competitor or country…" value={filter} onChange={e => setFilter(e.target.value)}/>{loading && <p className="muted">Loading saved searches…</p>}{error && <p className="error" role="alert">{error}</p>}{!loading && !filtered.length && <p className="notice">{captures.length ? "No saved searches match this filter." : "Run a Meta search to save your first ad capture."}</p>}
    <div className="saved-searches">{filtered.map(c => <button key={c.id} className={c.id === selected ? "saved-search selected" : "saved-search"} onClick={() => { setSelected(c.id); setCapture(null); }}><span><strong>{c.company}</strong><small>{c.country} · {new Date(c.capturedAt).toLocaleString()}</small></span><span><b>{c.adCount} ads</b><small>{c.status}</small></span></button>)}</div>
    {detailLoading && <p className="progress">Opening saved capture…</p>}{capture && !detailLoading && <div className="saved-capture"><div className="saved-capture-title"><h3>{capture.company}</h3><a href={capture.url} target="_blank" rel="noreferrer">Meta search ↗</a></div><p className="identity-warning">Historical capture from {new Date(capture.capturedAt).toLocaleString()}. Advertiser identity and current ad status are not verified.</p>{capture.screenshot && <details><summary>Saved browser screenshot</summary><a href={capture.screenshot} target="_blank" rel="noreferrer"><img className="saved-screenshot" src={capture.screenshot} alt={`Meta search results for ${capture.company} captured at ${capture.capturedAt}`}/></a></details>}<AdCards key={capture.id} ads={capture.ads} company={capture.company}/><details><summary>Full search evidence</summary><pre>{capture.evidence}</pre></details><a className="download-capture" href={`/api/ads?capture=${capture.id}`} target="_blank" rel="noreferrer">Open saved JSON ↗</a></div>}
  </section>;
}

