"use client";
import { useEffect, useRef, useState } from "react";

export default function LiveBrowserView({ runId }: {runId:string}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [status,setStatus]=useState("Connecting to live browser…");
  const [state,setState]=useState("connecting");
  const [hasFrame,setHasFrame]=useState(false);
  const [url,setUrl]=useState("");
  useEffect(()=>{
    let disposed=false, decoding=false, pending:string|undefined;
    const stream=new EventSource(`/api/live-browser?runId=${encodeURIComponent(runId)}`);
    function draw(data:string){
      if(disposed)return;
      if(decoding){pending=data;return;}
      decoding=true;
      const image=new Image();
      image.onload=()=>{
        const element=canvas.current;
        if(!disposed&&element){
          if(element.width!==image.naturalWidth||element.height!==image.naturalHeight){element.width=image.naturalWidth;element.height=image.naturalHeight;}
          element.getContext("2d")?.drawImage(image,0,0);
          setHasFrame(true);
        }
        decoding=false;const next=pending;pending=undefined;if(next)draw(next);
      };
      image.onerror=()=>{decoding=false;};
      image.src=`data:image/jpeg;base64,${data}`;
    }
    stream.addEventListener("frame",event=>{const frame=JSON.parse((event as MessageEvent).data);draw(frame.data);});
    stream.addEventListener("page",event=>setUrl(JSON.parse((event as MessageEvent).data).url||""));
    stream.addEventListener("status",event=>{const data=JSON.parse((event as MessageEvent).data);setStatus(data.message);setState(data.state);});
    stream.onerror=()=>{setState("reconnecting");setStatus("Live connection interrupted. Reconnecting…");};
    return()=>{disposed=true;stream.close();pending=undefined;};
  },[runId]);
  return <div className="live-browser-view"><div className="live-stream-state"><span className={`stream-dot ${state}`}/><span>{status}</span><b>LIVE STREAM</b></div>{url&&<div className="live-stream-url" title={url}>{url}</div>}<div className="live-canvas-wrap"><canvas ref={canvas} aria-label="Live Playwright browser stream" role="img" className={hasFrame?"":"canvas-pending"}/>{!hasFrame&&<div className="live-stream-placeholder"><span>◉</span><h3>{state==="unavailable"?"Start the live browser service":"Connecting to the Playwright browser"}</h3><p>{state==="unavailable"?"Run bun run browser in another terminal, then retry your research.":"Navigation, scrolling, and clicks will appear here continuously."}</p></div>}</div><p className="live-stream-note">Continuous Chromium screencast from Playwright’s browser · view only</p></div>;
}
