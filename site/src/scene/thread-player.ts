/** Coalesce seeks while a frame is in flight. Playback always draws the newest time. */
export async function startDrawingThread(canvas:HTMLCanvasElement,art:HTMLElement,failed:()=>void,allowSoftware=false) {
  const thread=new Worker(new URL('./drawing-thread.ts',import.meta.url),{type:'module'});
  let busy=false,pending=false,software=false,closed=false;
  let started=0, elapsed=0, samples=0, limit=Infinity;
  const frame={type:'frame',seconds:0,width:1,height:1,top:0,bottom:1,dark:false,detail:1,ratio:1};
  function draw(){
    if(closed)return;
    if(busy){pending=true;return;}
    busy=true;pending=false;started=performance.now();
    thread.postMessage({...frame,ratio:Math.min(frame.ratio,limit)});
  }
  try {
    canvas.width=canvas.height=1;
    const offscreen=canvas.transferControlToOffscreen();
    await new Promise<void>((resolve,reject)=>{
      thread.onerror=()=>reject(Error('Drawing thread unavailable'));
      thread.onmessage=({data})=>{
        if(data.type==='failed')reject(Error('Scene unavailable'));
        if(data.type==='ready'){software=data.software;resolve();}
      };
      thread.postMessage({type:'init',canvas:offscreen,allowSoftware,width:Math.max(1,art.clientWidth),height:Math.max(1,art.clientHeight)},[offscreen]);
    });
  } catch(error){thread.terminate();throw error;}
  thread.onerror=failed;
  thread.onmessage=({data})=>{
    if(closed)return;
    if(data.type==='failed'){failed();return;}
    elapsed+=performance.now()-started;
    if(++samples>=45){
      if(elapsed/samples>55){
        if(limit<=.45){failed();return;}
        limit=Math.min(frame.ratio,limit)*.75;
      }
      elapsed=0;samples=0;
    }
    busy=false;
    if(pending)draw();
  };
  return {
    seek(seconds:number){frame.seconds=seconds;draw();},
    resize(width:number,height:number){
      frame.width=width;frame.height=height;
      const film=art.closest('#film')!;
      const y=art.getBoundingClientRect().top;
      frame.top=film.querySelector('.film-copy')!.getBoundingClientRect().bottom-y+8;
      frame.bottom=film.querySelector('.transport')!.getBoundingClientRect().top-y-8;
    },
    setTheme(dark:boolean){frame.dark=dark;},
    setQuality(q:{pixelRatio:number;detail:number}){
      frame.ratio=software?Math.min(.50,q.pixelRatio):q.pixelRatio;
      frame.detail=software ? .5 : q.detail;
    },
    dispose(){closed=true;thread.terminate();}
  };
}
