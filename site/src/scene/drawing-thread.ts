import type {createScene,SceneData} from './scene';
import type {Word} from '../lab/engine';
import menu from '../data/menu.json';

interface Init {type:'init';canvas:OffscreenCanvas;allowSoftware:boolean;width:number;height:number}
interface Frame {type:'frame';seconds:number;dark:boolean;ratio:number;detail:number;width:number;height:number;top:number;bottom:number}
let scene:ReturnType<typeof createScene>;
let last:Frame|undefined;
let data:SceneData;
self.onmessage=async({data:message}:MessageEvent<Init|Frame>)=>{
  try {
    if(message.type==='init'){
      const {canvas}=message;
      const gl=canvas.getContext('webgl2',{failIfMajorPerformanceCaveat:!message.allowSoftware});
      if(!gl)throw Error('WebGL unavailable');
      canvas.addEventListener('webglcontextlost',()=>self.postMessage({type:'failed'}));
      const info=gl.getExtension('WEBGL_debug_renderer_info');
      const renderer=String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER));
      const software=/swiftshader|llvmpipe|software|softpipe|basic render/i.test(renderer);
      if(software && !message.allowSoftware){self.postMessage({type:'failed'});return;}
      canvas.width=message.width;canvas.height=message.height;
      const [{createScene},image,font]=await Promise.all([
        import('./scene'),
        fetch('/samples/menu.png').then(r=>r.blob()).then(blob=>createImageBitmap(blob)),
        new FontFace('Tiro','url(/fonts/tiro.ttf)').load()
      ]);
      (self as unknown as {fonts:FontFaceSet}).fonts.add(font);
      data={width:menu.width,height:menu.height,words:menu.words as Word[],image,quality:software?'low':'high'};
      scene=createScene(canvas,data);
      self.postMessage({type:'ready',software});
      return;
    }
    data.framing={top:message.top,bottom:message.bottom};
    if(!last||message.ratio!==last.ratio||message.detail!==last.detail)
      scene.setQuality({pixelRatio:message.ratio,detail:message.detail});
    if(!last||message.width!==last.width||message.height!==last.height||message.top!==last.top||message.bottom!==last.bottom)
      scene.resize(message.width,message.height);
    if(!last||last.dark!==message.dark)scene.setTheme(message.dark);
    scene.seek(message.seconds);
    last=message;
    self.postMessage({type:'drawn'});
  } catch {self.postMessage({type:'failed'});}
};
