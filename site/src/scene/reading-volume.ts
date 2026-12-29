import * as T from 'three';
import type {Reading} from '../lab/engine';
import {drawing,printWord} from './word-mask';

/** Read the front and sides of the raised glyphs by intersecting oblique
 * orthographic rays with a height field. Two textures serve the whole page. */
export function readingVolume(canvas:OffscreenCanvas|HTMLCanvasElement, image:CanvasImageSource, reading:Pick<Reading,'width'|'height'|'words'>) {
  const {width,height,words}=reading;
  const scale=Math.min(1,1536/Math.max(width,height));
  const mask=drawing(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)));
  mask.scale(mask.canvas.width/width,mask.canvas.height/height);
  mask.font='72px Tiro, Georgia, serif';
  const depth=Math.max(1,Math.min(width,height)*.041);
  for(const word of words) {
    const [x,y,r,b]=word.box;
    // The mask encodes confidence, maximum height and dotted proof marks.
    const confidence=Math.max(0,Math.min(1,word.confidence/100));
    const relief=Math.min(1,(b-y)*.54/depth)*(.13+.87*confidence);
    mask.fillStyle='rgb('+Math.round(255*confidence)+' '+Math.round(255*relief)+' 0)';
    printWord(mask,word);
    if(confidence<.90) {
      const dash=Math.max(1,(b-y)*.12);
      mask.fillStyle='rgb(0 0 255)';
      for(let i=x;i<r;i+=2*dash) mask.fillRect(i,b+dash,Math.min(dash,r-i),dash);
    }
  }
  const stock=drawing(mask.canvas.width,mask.canvas.height);
  stock.drawImage(image,0,0,stock.canvas.width,stock.canvas.height);
  const page=new T.CanvasTexture(stock.canvas);
  const ink=new T.CanvasTexture(mask.canvas);
  const uniforms={photo:{value:page},ink:{value:ink},time:{value:0},slope:{value:new T.Vector2(depth/width,depth/height)}};
  const stage=new T.Scene();
  const material=new T.ShaderMaterial({uniforms,
    vertexShader:'varying vec2 p; void main(){p=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 p;
      uniform sampler2D photo,ink;
      uniform vec2 slope;
      uniform float time;
      vec4 maskAt(vec2 pos){return texture2D(ink,vec2(pos.x,1.-pos.y));}
      float crossed(float y){return smoothstep(0.,.14,time*1.27-y);}
      void main(){
        vec3 color=texture2D(photo,vec2(p.x,1.-p.y)).rgb;
        float scan=time*1.27;
        float glow=exp(-abs(p.y-scan)*68.);
        float shade=0.;
        for(int i=1;i<=6;i++){
          float z=float(i)/7.;
          vec2 at=p+z*slope*vec2(1.5,-.87);
          vec4 m=maskAt(at);
          shade=max(shade,m.a*smoothstep(z-.08,z+.08,m.g*crossed(at.y))*(1.-z*.55));
        }
        color=mix(color,vec3(.18,.10,.065),shade*.60);
        color=mix(color,vec3(.66,.90,.91),glow*.63);
        vec2 eye=vec2(.48+.36*time,-.84)*slope;
        for(int i=0;i<=20;i++){
          float z=1.-float(i)/20.;
          vec2 at=p-z*eye;
          vec4 m=maskAt(at);
          float rise=m.g*crossed(at.y);
          if(m.a>.23 && rise>.001 && z<=rise){
            vec3 face=m.r<.895?vec3(1.,.68,.28):vec3(.47,.77,.80);
            vec4 top=maskAt(p-rise*eye);
            float cap=smoothstep(.12,.78,top.a)*step(rise-.025,top.g*crossed(at.y));
            color=mix(color,mix(vec3(.38,.24,.16),face,cap),m.a);
            break;
          }
        }
        vec4 mark=maskAt(p);
        color=mix(color,vec3(.92,.53,.16),mark.b*mark.a*crossed(p.y));
        gl_FragColor=vec4(color,1.);
      }`});
  const plane=new T.PlaneGeometry(2,2);
  stage.add(new T.Mesh(plane,material));
  const camera=new T.Camera();
  const renderer=new T.WebGLRenderer({canvas,antialias:false});
  renderer.setSize(canvas.width,canvas.height,false);
  return {seek(seconds:number){
    uniforms.time.value=Math.min(1,Math.max(0,seconds/2.5));
    renderer.render(stage,camera);
  },resize(w:number,h:number){renderer.setSize(Math.max(1,w),Math.max(1,h),false);},
    dispose(){ink.dispose();page.dispose();plane.dispose();material.dispose();renderer.dispose();renderer.forceContextLoss();}};
}
