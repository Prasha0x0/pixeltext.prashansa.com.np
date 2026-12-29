import { CanvasTexture, SRGBColorSpace } from "three";
import {drawing} from "./word-mask";

function texture(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) {
  const result = new CanvasTexture(ctx.canvas);
  result.colorSpace = SRGBColorSpace;
  return result;
}

/** Material relief stays fixed in picture space when the camera or beam moves. */
export function paperSurface(image: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1.6, 1600 / Math.max(width, height));
  const ctx = drawing(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height);
  let seed = 1947;
  function sample() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const raster=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height);
  const {data,width:w,height:h}=raster;
  for(let i=0;i<w*h/30;i++){
    const x=Math.floor(sample()*w),y=Math.floor(sample()*h);
    const bright=sample()>.5,length=1+Math.floor(sample()*5),slope=sample()*2-1;
    for(let j=0;j<length && x+j<w;j++){
      const row=y+Math.round(slope*j/length);
      if(row<0 || row>=h)continue;
      const k=4*(row*w+x+j);
      for(let c=0;c<3;c++) data[k+c]=bright?data[k+c]+(255-data[k+c])*.27:data[k+c]*.955;
    }
  }
  ctx.putImageData(raster,0,0);
  return texture(ctx);
}
