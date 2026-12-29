import {readingVolume} from './reading-volume';
import type {Reading} from '../lab/engine';

type Init={canvas:OffscreenCanvas;image:ImageBitmap;reading:Pick<Reading,'width'|'height'|'words'>};
let volume:ReturnType<typeof readingVolume>;
let gl:WebGL2RenderingContext;
const pixel=new Uint8Array(4);
function draw(seconds:number){
  volume.seek(seconds);
  // Wait for rasterization before acknowledging each frame. This keeps a busy
  // software GPU available to paint the page and respond to the copy button.
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
}
self.onmessage=async({data}:MessageEvent<Init|number>)=>{
  try {
    if(typeof data==='number'){
      draw(data);
      self.postMessage('drawn');
      return;
    }
    const font=await new FontFace('Tiro','url(/fonts/tiro.ttf)').load();
    (self as unknown as {fonts:FontFaceSet}).fonts.add(font);
    data.canvas.addEventListener('webglcontextlost',()=>self.postMessage('failed'));
    volume=readingVolume(data.canvas,data.image,data.reading);
    data.image.close();
    gl=data.canvas.getContext('webgl2')!;
    draw(0);
    self.postMessage('ready');
  } catch {self.postMessage('failed');}
};
