import type {Reading} from '../lab/engine';
import {liftPosition,readingTime,scanPosition,wordPose} from './timeline';

/** One canvas for long pages avoids a separate texture allocation per word. */
export function flatReading(canvas:HTMLCanvasElement, image:HTMLImageElement, reading:Reading) {
  const ctx=canvas.getContext('2d');
  if (!ctx) throw Error('Canvas unavailable');
  const {width,height,words}=reading;
  const scale=Math.min(1,1200/Math.max(width,height));
  canvas.width=Math.max(1,Math.round(width*scale));
  canvas.height=Math.max(1,Math.round(height*scale));
  ctx.scale(canvas.width/width,canvas.height/height);
  return {
    seek(elapsed:number) {
      const time=readingTime(elapsed);
      const beamY=scanPosition(time)*height;
      const lift=liftPosition(time);
      ctx.drawImage(image,0,0,width,height);
      ctx.fillStyle='rgba(49,85,93,.22)';
      ctx.fillRect(0,0,width,beamY);
      for (const {text,confidence,box:[x,y,r,b]} of words) {
        const pose=wordPose(lift,b/height,confidence);
        if (!pose.progress) continue;
        const top=Math.max(0,y-pose.height*height*.046);
        const left=Math.min(width-(r-x),Math.max(0,x+(pose.progress*.02+pose.tremor)*width));
        ctx.fillStyle=confidence<90?'#442b1b':'#243637';
        ctx.fillRect(left,top,r-x,b-y);
        ctx.fillStyle=confidence<90?'#ffca8e':'#fff9e8';
        ctx.font=Math.max(1,b-y)+'px Tiro, Georgia, serif';
        ctx.textBaseline='top';
        ctx.fillText(text,left,top,r-x);
        if(confidence<90) {
          ctx.beginPath();ctx.setLineDash([3/scale,2/scale]);
          ctx.strokeStyle='#ffca8e';ctx.moveTo(left,top+b-y);ctx.lineTo(left+r-x,top+b-y);ctx.stroke();
        }
      }
      ctx.fillStyle='#a7eff9';
      ctx.fillRect(0,beamY,width,2/scale);
    },
    dispose() {canvas.width=canvas.height=1;}
  };
}
