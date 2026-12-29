import type { Word } from '../lab/engine';

export type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export function drawing(width:number,height:number):Context {
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width,height) :
    Object.assign(document.createElement('canvas'),{width,height});
  return canvas.getContext('2d',{willReadFrequently:true}) as Context;
}

/** Fit the shaped ink, including matras and descenders, inside the returned box. */
export function printWord(ctx:Context,word:Word) {
  const [x,y,r,b] = word.box;
  const metric=ctx.measureText(word.text);
  const w=metric.actualBoundingBoxLeft+metric.actualBoundingBoxRight;
  const h=metric.actualBoundingBoxAscent+metric.actualBoundingBoxDescent;
  if (w<=0 || h<=0 || r<=x || b<=y) return;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale((r-x)/w,(b-y)/h);
  ctx.fillText(word.text,metric.actualBoundingBoxLeft,metric.actualBoundingBoxAscent);
  ctx.restore();
}
