import type { Reading, Word } from "../lab/engine";
import * as T from "three";
import {readingVolume} from "./reading-volume";
import {createInkRelief} from "./ink-relief";

export type SceneData = Pick<Reading, "width" | "height" | "words"> & {
  /** Decoded picture in the same orientation as the reading. Owned by the caller. */
  image: CanvasImageSource;
  quality?: "low" | "high";
  inset?: boolean;
  framing?: {top:number;bottom:number};
};

export function createScene(canvas:HTMLCanvasElement|OffscreenCanvas,data:SceneData) {
  const stage=data.inset ? undefined : createInkRelief(data);
  if(!stage){
    const effect=createReadingEffect(canvas,data);
    return {...effect,seek(t:number){effect.seek((t-4)*2.5/7.2);},
      setTheme(_dark:boolean){},setQuality(_quality:{detail:number;pixelRatio:number}){}};
  }
  const low=data.quality==='low';
  const w=('clientWidth' in canvas && canvas.clientWidth)||canvas.width;
  const h=('clientHeight' in canvas && canvas.clientHeight)||canvas.height;
  const renderer=new T.WebGLRenderer({canvas,antialias:!low});

  const relief=stage;
  let seconds=0;
  renderer.setPixelRatio(low?.50:Math.min(2,globalThis.devicePixelRatio||1));
  function seek(t:number) {
    seconds=t;
    relief.seek(t);
    renderer.render(relief.world,relief.camera);
  }
  function resize(w:number,h:number) {
    let framing=data.framing;
    if(!framing && 'closest' in canvas && w<h){
      const film=canvas.closest('#film');
      if(film){
        const y=canvas.getBoundingClientRect().top;
        framing={top:film.querySelector('.film-copy')!.getBoundingClientRect().bottom-y,
          bottom:film.querySelector('.transport')!.getBoundingClientRect().top-y};
      }
    }
    relief.resize(Math.max(1,w),Math.max(1,h),framing);
    renderer.setSize(w,h,false);
    seek(seconds);
  }
  resize(w,h);
  return {seek,resize,setQuality(q:{detail:number;pixelRatio:number}){
    renderer.setPixelRatio(q.detail<1?Math.min(.50,q.pixelRatio):q.pixelRatio);
  },setTheme(dark:boolean){stage.setTheme(dark);seek(seconds);},
    dispose(){stage.dispose();renderer.dispose();renderer.forceContextLoss();}};
}

export function createReadingEffect(canvas:HTMLCanvasElement|OffscreenCanvas,data:SceneData) {
  const effect=readingVolume(canvas,data.image,data);
  effect.seek(0);
  return effect;
}

export async function loadData(): Promise<SceneData> {
  const {default: menu} = await import('../data/menu.json');
  const image = new Image();
  image.src = '/samples/menu.png';
  await Promise.all([image.decode(), document.fonts.load('32px Tiro', 'चिया')]);
  return {width:menu.width,height:menu.height,words:menu.words as Word[],image};
}
