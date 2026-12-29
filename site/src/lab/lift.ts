import type {Reading} from './engine';

/** Transfer the decoded pixels directly. A slow renderer can have at most one
 * frame pending, so copying and selecting words stay on the document thread. */
export async function startLift(canvas:HTMLCanvasElement, image:HTMLImageElement, reading:Reading,
    signal:AbortSignal, failed:()=>void) {
  const {width,height,words}=reading;
  const scale=Math.min(1,1536/Math.max(width,height));
  const bitmap=await createImageBitmap(image,{resizeWidth:Math.max(1,Math.round(width*scale)),
    resizeHeight:Math.max(1,Math.round(height*scale))});
  if(signal.aborted){bitmap.close();throw Error('Cancelled');}
  const worker=new Worker(new URL('../scene/reading-thread.ts',import.meta.url),{type:'module'});
  let busy=false,lastFrame=-Infinity;
  try {
    const visible=image.getBoundingClientRect();
    const density=Math.min(1.5,devicePixelRatio);
    const ratio=Math.min(1,840/Math.max(width,height),
      (visible.width||width)*density/width,(visible.height||height)*density/height);
    canvas.width=Math.max(1,Math.round(width*ratio));
    canvas.height=Math.max(1,Math.round(height*ratio));
    const surface=canvas.transferControlToOffscreen();
    await new Promise<void>((resolve,reject)=>{
      signal.addEventListener('abort',()=>{worker.terminate();reject(Error('Cancelled'));},{once:true});
      worker.onerror=()=>reject(Error('Drawing thread unavailable'));
      worker.onmessage=({data})=>data==='ready'?resolve():reject(Error('WebGL unavailable'));
      worker.postMessage({canvas:surface,image:bitmap,reading:{width,height,words}},[surface,bitmap]);
    });
  } catch(error){worker.terminate();bitmap.close();throw error;}
  canvas.dataset.renderer='relief';
  worker.onerror=failed;
  worker.onmessage=({data})=>{busy=false;if(data==='failed')failed();};
  return {seek(seconds:number){
    if(busy || seconds-lastFrame<1/24)return;
    lastFrame=seconds;
    busy=true;
    worker.postMessage(seconds);
  },dispose(){worker.terminate();}};
}
