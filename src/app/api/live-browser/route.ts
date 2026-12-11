import { LiveCdp } from "@/lib/mcp/live-browser";
import { getLiveRun, validRun } from "@/lib/mcp/watch";

export async function GET(request: Request) {
  const runId = new URL(request.url).searchParams.get("runId");
  if (!validRun(runId)) return Response.json({error:"Invalid browser run"},{status:400});
  let dispose: () => void = () => {};
  const stream = new ReadableStream({
    start(controller) {
      let closed = false, cdp: LiveCdp | null = null, session = "", currentTarget = "", connecting = false, lastFrame = 0;
      const encode = new TextEncoder();
      const emit = (event: string, data: unknown) => { if (!closed && (event !== "frame" || (controller.desiredSize ?? 1) >= 0)) { try { controller.enqueue(encode.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)); } catch {} } };
      let active = false;
      async function connect() {
        if (closed || connecting) return;
        connecting = true;
        try {
          active = await getLiveRun() === runId;
          if (!active) { const old=cdp; cdp=null;old?.close();emit("status",{state:"waiting",message:"Waiting for this run to control the Playwright browser…"}); return; }
          if (cdp) {
            const targets = await cdp.send("Target.getTargets");
            const pages = (targets.targetInfos as {targetId:string;type:string;url:string}[]).filter(t=>t.type==="page");
            const next = pages.filter(t=>t.url!=="about:blank").at(-1)||pages.at(-1);
            if(next?.targetId === currentTarget) return;
            const old=cdp;cdp=null;old.close();
          }
          cdp = await LiveCdp.connect();
          const targets = await cdp.send("Target.getTargets");
          const pages = (targets.targetInfos as {targetId:string;type:string;url:string;title:string}[]).filter(t => t.type === "page");
          const target = pages.filter(t => t.url !== "about:blank").at(-1) || pages.at(-1);
          if (!target) throw new Error("Waiting for Playwright to open a browser page…");
          currentTarget = target.targetId;
          const attached = await cdp.send("Target.attachToTarget",{targetId:target.targetId,flatten:true});
          session = String(attached.sessionId);
          const connection = cdp;
          cdp.onClose = () => { if(cdp!==connection)return;cdp = null; if (!closed) emit("status",{state:"reconnecting",message:"Reconnecting to the live browser…"}); };
          cdp.onEvent = event => {
            if (!active || event.sessionId !== session) return;
            if (event.method === "Page.screencastFrame") {
              void cdp?.send("Page.screencastFrameAck",{sessionId:event.params?.sessionId},session).catch(()=>{});
              if (Date.now()-lastFrame < 80) return;
              lastFrame = Date.now();
              emit("frame",{data:event.params?.data,at:Date.now()});
            }
            if (event.method === "Page.frameNavigated") {
              const frame = event.params?.frame as {parentId?:string;url?:string};
              if (!frame.parentId) emit("page",{url:frame.url});
            }
          };
          await cdp.send("Page.enable",{},session);
          await cdp.send("Page.startScreencast",{format:"jpeg",quality:70,maxWidth:1440,maxHeight:1000,everyNthFrame:1},session);
          emit("page",{url:target.url,title:target.title});
          emit("status",{state:"live",message:"Live browser connected · Chromium screencast"});
        } catch {
          const old = cdp; cdp = null; old?.close();
          emit("status",{state:"unavailable",message:"Live browser is unavailable. Start bun run browser in a separate terminal."});
        } finally { connecting = false; }
      }
      const poll = setInterval(()=>{void connect();},1500);
      const heartbeat = setInterval(()=>emit("ping",{at:Date.now()}),10000);
      dispose = () => { if (closed) return; closed = true; clearInterval(poll);clearInterval(heartbeat); if(cdp && session) void cdp.send("Page.stopScreencast",{},session).catch(()=>{}).finally(()=>cdp?.close()); else cdp?.close(); try{controller.close();}catch{} };
      request.signal.addEventListener("abort",dispose,{once:true});
      void connect();
    },
    cancel() { dispose(); },
  });
  return new Response(stream,{headers:{"Content-Type":"text/event-stream","Cache-Control":"no-cache, no-transform","Connection":"keep-alive","X-Accel-Buffering":"no"}});
}
