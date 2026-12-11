"use client";
import { useEffect, useState } from "react";
import LiveBrowserView from "./live-browser-view";
type Event = { id: string; at: string; action: string; status: string; url?: string; details?: string; screenshot?: string };

export default function BrowserWatch({ runId, active, progress }: { runId: string; active: boolean; progress: string }) {
  const [events, setEvents] = useState<Event[]>([]);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    if (!runId) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch(`/api/browser-watch?runId=${encodeURIComponent(runId)}`, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load browser activity");
        if (!disposed) { setEvents(data.events); setError(""); }
      } catch (e) { if (!disposed) setError(e instanceof Error ? e.message : "Activity unavailable"); }
      if (!disposed && active) timer = setTimeout(refresh, 1000);
    }
    void refresh();
    return () => { disposed = true; controller.abort(); clearTimeout(timer); };
  }, [runId, active]);
  const frames = events.filter(e => e.screenshot);
  const frame = frames.find(e => e.id === selected) ?? frames[frames.length - 1];
  const latest = events[events.length - 1];
  const currentUrl = [...events].reverse().find(e => e.url)?.url;
  const viewedUrl = frame?.url;
  const queryName = (() => { try { return currentUrl ? new URL(currentUrl).searchParams.get("q") : null; } catch { return null; } })();
  const viewedName = (() => { try { return viewedUrl ? new URL(viewedUrl).searchParams.get("q") : null; } catch { return null; } })();
  return <section className="panel browser-watch" aria-label="Watch Playwright browser">
    <div className="watch-heading"><div><span className="eyebrow">PLAYWRIGHT BROWSER</span><h2>Watch Playwright work</h2></div><span className={active ? "watch-live" : "watch-idle"}>{active ? "● Updating" : runId ? "Session finished" : "Ready"}</span></div>
    <p className="watch-explanation">Watch the live Playwright browser during navigation, scrolling, and clicks. The activity log records each action below.</p>
    <div className="browser-current" role="status"><strong>{queryName ? `Searching advertiser: ${queryName}` : active ? "Researching target website" : runId ? "Browser session complete" : "Ready to open your website"}</strong><span>{progress || latest?.action || "Enter a website on the left and run competitor research."}</span></div>
    {queryName && <p className="identity-warning">Meta keyword search for <b>{queryName}</b>. Results can include other businesses. Advertiser identity is not verified by a keyword match.</p>}
    <div className="watch-address" title={selected ? viewedUrl : currentUrl}>◉ <span>{(selected ? viewedUrl : currentUrl) || "No page opened yet"}</span>{(selected ? viewedUrl : currentUrl) && <a href={selected ? viewedUrl : currentUrl} target="_blank" rel="noreferrer" aria-label="Open current browser URL">↗</a>}</div>
    <div className="watch-screen">{runId && !selected ? <LiveBrowserView key={runId} runId={runId}/> : frame?.screenshot ? <a href={frame.screenshot} target="_blank" rel="noreferrer">
      {/* Screenshots are dynamic evidence served by our API. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frame.screenshot} alt={`Playwright screenshot of ${frame.url || "the current page"} at ${new Date(frame.at).toLocaleTimeString()}`}/>
    </a> : <div className="watch-placeholder"><span>◎</span><h3>{active ? "Waiting for the first browser screenshot…" : "Your browser preview will appear here"}</h3><p>{latest?.action || "Watch the target website and each competitor’s Meta search, one by one."}</p></div>}</div>
    <div className="watch-caption"><span>{selected && frame ? `${viewedName || "Website"} · Saved frame ${new Date(frame.at).toLocaleTimeString()}` : "Watching the live browser"}</span>{selected ? <button onClick={() => setSelected(null)}>Return to live stream ↗</button> : <span>Saved screenshots available in activity</span>}</div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="watch-timeline" role="log" aria-label="Browser activity"><h3>Activity <span>{events.length} events</span></h3>{events.map(event => <div className={`watch-event ${event.status}`} key={event.id}><time>{new Date(event.at).toLocaleTimeString()}</time><div><strong>{event.action}</strong><span className="event-status">{event.status}</span>{event.url && <a href={event.url} target="_blank" rel="noreferrer">{event.url}</a>}{event.screenshot && <button onClick={() => setSelected(event.id)}>View this screenshot ↗</button>}{event.details && <details><summary>Captured details</summary><pre>{event.details}</pre></details>}</div></div>)}{!events.length && <p className="muted">Waiting for Playwright activity…</p>}</div>
  </section>;
}
