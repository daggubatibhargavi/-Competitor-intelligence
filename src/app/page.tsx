"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import BrowserWatch from "./browser-watch";
import SavedAdLibrary, { AdCards } from "./ad-library";
import type { MetaAd } from "@/lib/meta/types";
type Message = { role: "user" | "assistant"; content: string };
type Ad = { id?: string; ads?: MetaAd[]; company: string; status: string; url?: string; evidence?: string; error?: string; note?: string; advertiserPages?: string[]; destinationDomains?: string[] };
type Report = { report: string; warning?: string; liveSearchUsed?: boolean };
async function post(path: string, body: unknown) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  const data = await r.json(); if (!r.ok) throw new Error(data.error || "Request failed"); return data;
}
export default function Home() {
  const [runId, setRunId] = useState("");
  const watchRun = useRef("");
  async function beginWatch() {
    const run = await post("/api/browser-watch", {});
    watchRun.current = run.runId;
    setRunId(run.runId);
  }
  const [website,setWebsite]=useState("https://craftmuni.com/");
  const [task,setTask]=useState("Find direct and indirect competitors, explain why they compete, and compare their positioning.");
  const [country,setCountry]=useState("IN"), [auto,setAuto]=useState(true), [busy,setBusy]=useState(false), [progress,setProgress]=useState(""), [error,setError]=useState("");
  const [report,setReport]=useState<Report|null>(null), [names,setNames]=useState(""), [ads,setAds]=useState<Ad[]>([]), [tab,setTab]=useState("report");
  const [messages,setMessages]=useState<Message[]>([]), [prompt,setPrompt]=useState(""), [chatBusy,setChatBusy]=useState(false), [chatError,setChatError]=useState("");
  async function searchAds(companies:string[]) {
    setTab("ads"); setAds([]);
    for(const [i,company] of companies.entries()) {
      setProgress(`Searching Meta Ad Library · ${i+1}/${companies.length} · ${company}`);
      try { const result=await post("/api/ads",{company,country,runId:watchRun.current}); setAds(a=>[...a,result]); }
      catch(e){setAds(a=>[...a,{company,status:"error",error:e instanceof Error?e.message:"Search failed"}]);}
    }
  }
  async function research(e:React.FormEvent) {
    e.preventDefault(); setBusy(true);setError("");setReport(null);setAds([]);setNames("");setTab("report");
    try {
      await beginWatch();
      setProgress("Reading the website and researching competitors…");
      const data=await post("/api/research",{url:website,task,runId:watchRun.current});setReport(data);
      if(auto){setProgress("Preparing competitor searches…");const extracted=await post("/api/competitors",{report:data.report});setNames(extracted.companies.join("\n"));if(extracted.companies.length)await searchAds(extracted.companies);else setError("No competitor names were found. Enter names below to search manually.");}
    }catch(e){setError(e instanceof Error?e.message:"Research failed");}finally{setBusy(false);setProgress("");}
  }
  async function manual(){const companies=[...new Set(names.split(/[\n,]/).map(n=>n.trim()).filter(Boolean))].slice(0,5);if(!companies.length){setError("Enter at least one company name.");return;}setBusy(true);setError("");try{await beginWatch();await searchAds(companies);}catch(e){setError(e instanceof Error?e.message:"Search failed");}finally{setBusy(false);setProgress("");}}
  async function chat(e:React.FormEvent){e.preventDefault();if(!prompt.trim()||chatBusy)return;const next:Message[]=[...messages,{role:"user",content:prompt.trim()}];setMessages(next);setPrompt("");setChatBusy(true);setChatError("");try{const data=await post("/api/chat",{messages:next.slice(-20),context:{website,report:report?.report,liveSearchUsed:report?.liveSearchUsed,ads:ads.map(a=>({...a,evidence:a.evidence?.slice(0,6000)}))}});setMessages([...next,{role:"assistant",content:data.reply}]);}catch(e){setChatError(e instanceof Error?e.message:"Chat failed");}finally{setChatBusy(false);}}
  function download(){const href=URL.createObjectURL(new Blob([JSON.stringify({website,report,ads},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=href;a.download="competitor-research.json";a.click();URL.revokeObjectURL(href);}
  return <div className="workspace"><aside className="rail"><Link className="brand" href="/" aria-label="Scout home">s<span>◆</span></Link><div className="rail-line"/><span className="rail-icon">⌕</span><span className="rail-caption">SCOUT</span><span className="rail-bottom">01</span></aside><main>
    <header><span>Workspace <b>/</b> Competitor intelligence</span><span className="model-pill">● Gemini 3.5 Flash Lite</span></header>
    <Link className="open-creative-library" href="/library">▦ Open visual creative library ↗</Link><Link className="open-creative-library" href="/relationships">⇄ Find website–ad relationship ↗</Link><section className="heading"><div><div className="eyebrow">RESEARCH STUDIO</div><h1>See who you’re up against<span>.</span></h1><p>Understand the competition. Explore their ads. Find your next move.</p></div><small>01 — DISCOVER</small></section>
    <div className="layout"><div className="research-column">

      <form className="panel setup" onSubmit={research}><div className="panel-title"><span className="step">01</span><h2>Start with a website</h2><small>Your research brief</small></div><label htmlFor="website">Website URL</label><input id="website" type="url" required value={website} onChange={e=>setWebsite(e.target.value)} disabled={busy}/><label htmlFor="task">What would you like to know?</label><textarea id="task" required value={task} onChange={e=>setTask(e.target.value)} rows={3} disabled={busy}/><div className="options"><label className="check"><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)} disabled={busy}/>Automatically search competitors’ Meta ads <small>Up to 5 companies</small></label><select aria-label="Meta ad country" value={country} onChange={e=>setCountry(e.target.value)} disabled={busy}>{[["ALL","All countries"],["IN","India"],["US","United States"],["GB","United Kingdom"],["CA","Canada"],["AU","Australia"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div><button className="primary" disabled={busy}>{busy?"Research in progress…":"Run competitor research"}<span>↗</span></button>{busy&&<p className="progress" role="status"><span className="spinner"/>{progress}</p>}{error&&<p className="error" role="alert">{error}</p>}</form>
      <section className="panel results"><div className="results-head"><div className="tabs"><button onClick={()=>setTab("report")} className={tab==="report"?"selected":""}>Research report</button><button onClick={()=>setTab("ads")} className={tab==="ads"?"selected":""}>Meta Ad Library <span>{ads.length}</span></button></div>{report&&<button className="text-button" onClick={download}>Export ↓</button>}</div>{tab==="report"?report?<div className="report"><div className="source-label">{report.liveSearchUsed?"● Live search used":"○ Candidate research · live search not used"}</div>{report.warning&&<p className="notice">{report.warning}</p>}<div className="prose">{report.report}</div></div>:<div className="empty"><div className="empty-art">◎<span>↗</span></div><h3>Your next insight starts here</h3><p>Add a website above. Your competitor report and ad research will appear here.</p><div className="empty-tags"><span>Competitor discovery</span><span>Ad evidence</span><span>AI follow-ups</span></div></div>:<div className="ad-results"><p className="muted">Active ads · {country} · keyword matches may include unrelated advertisers.</p>{ads.length===0&&<p className="notice">Run research or enter competitor names below to search Meta.</p>}{ads.map((ad,i)=><article className="ad-card" key={`${ad.company}-${i}`}><div className="ad-card-head"><h3>{ad.company}</h3><span className={`status ${ad.status}`}>{ad.status}</span></div>{ad.url&&<a href={ad.url} target="_blank" rel="noreferrer">Open in Meta Ad Library ↗</a>}{ad.error&&<p className="error">{ad.error}</p>}{ad.status==="restricted"&&<p className="notice">Meta restricted automated access. Open the library link to inspect results manually.</p>}{ad.status==="unconfirmed"&&<p className="notice">The page loaded, but ad results could not be confirmed.</p>}{ad.status==="empty"&&<p>No matching active ads were found in the captured page.</p>}<p className="identity-warning"><b>Advertiser identity: not verified.</b> This is a keyword search, not a confirmed company page.</p>{!!ad.destinationDomains?.length&&<p className="muted">Ad destination websites: {ad.destinationDomains.join(", ")}</p>}{!!ad.advertiserPages?.length&&<details><summary>Advertiser pages found in results</summary>{ad.advertiserPages.map(page=><p key={page}><a href={page} target="_blank" rel="noreferrer">{page} ↗</a></p>)}</details>}{ad.ads&&<AdCards key={ad.id} ads={ad.ads} company={ad.company}/>}<p className="muted">{ad.id ? "Saved locally · this capture remains available in Saved competitor ads." : ""}</p>{ad.evidence&&<details><summary>View captured page evidence</summary><pre>{ad.evidence}</pre></details>}<p className="muted">{ad.note}</p></article>)}</div>}</section>
      <section className="panel manual"><div className="panel-title"><span className="step">02</span><h2>Already know your competitors?</h2></div><p className="muted">Search up to 5 company names. One per line or separated by commas.</p><textarea aria-label="Competitor names" placeholder="Jaypore, Good Earth, Tjori" rows={2} value={names} onChange={e=>setNames(e.target.value)} disabled={busy}/><button type="button" className="secondary" onClick={manual} disabled={busy}>Search Meta Ad Library ↗</button></section>
<SavedAdLibrary refreshKey={ads.map(a=>a.id || a.company).join("|")}/><aside className="panel chat"><div className="chat-header"><div className="avatar">✧</div><div><h2>Ask your research assistant</h2><p>Powered by Gemini</p></div><button className="text-button" disabled={chatBusy} onClick={()=>{setMessages([]);setChatError("");}}>Clear</button></div><div className="chat-body" aria-live="polite">{messages.length===0&&<div className="welcome"><span className="eyebrow">MAKE SENSE OF THE SIGNAL</span><h3>What would you like<br/>to explore?</h3><p>Ask a question, refine your research brief, or analyze the evidence collected on the left.</p>{["What should I look for in competitor ads?","Help me write a better research brief","Where could this landing page improve?"].map(s=><button key={s} onClick={()=>setPrompt(s)}>{s}<span>↗</span></button>)}<p className="chat-note">Chat uses your report and captured ads as context. Run browser searches with the research controls.</p></div>}{messages.map((m,i)=><div className={`message ${m.role}`} key={i}><span>{m.role==="user"?"YOU":"GEMINI"}</span><div>{m.content}</div></div>)}{chatBusy&&<p className="progress"><span className="spinner"/>Thinking…</p>}{chatError&&<p className="error" role="alert">{chatError}</p>}</div><form className="compose" onSubmit={chat}><label className="sr-only" htmlFor="prompt">Your question for Gemini</label><textarea id="prompt" placeholder="Ask about competitors, ads, or strategy…" rows={3} value={prompt} maxLength={12000} onChange={e=>setPrompt(e.target.value)}/><div><span>Check important claims against sources.</span><button className="send" disabled={chatBusy||!prompt.trim()} aria-label="Send message">↑</button></div></form></aside></div><aside className="browser-dock" aria-label="Playwright browser panel"><BrowserWatch key={runId || "idle"} runId={runId} active={busy} progress={progress}/></aside></div><footer>SCOUT <span>Research with evidence. Decide with confidence.</span></footer></main></div>;
}









