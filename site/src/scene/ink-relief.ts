import * as T from 'three';
import { contours } from 'd3-contour';
import type { SceneData } from './scene';
import type { Word } from '../lab/engine';
import {drawing, printWord} from './word-mask';
import {batchWords} from './word-batch';
import {frameAt} from './timeline';
import {makeDesk} from './desk';
import { paperSurface } from './surfaces';

// Retain the subpixel outline while removing vertices along straight ink edges.
function simplify(points:T.Vector2[], tolerance:number) {
  const kept=[points[0]];
  function trace(a:number,b:number) {
    const start=points[a], end=points[b];
    const dx=end.x-start.x,dy=end.y-start.y;
    let far=tolerance*tolerance, split=-1;
    for(let i=a+1;i<b;i++) {
      const px=points[i].x-start.x,py=points[i].y-start.y;
      const t=Math.min(1,Math.max(0,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
      const d=(px-t*dx)**2+(py-t*dy)**2;
      if(d>far){far=d;split=i;}
    }
    if(split<0){kept.push(end);return;}
    trace(a,split);trace(split,b);
  }
  trace(0,points.length-1);
  return kept.length>=3?kept:points;
}

/** Coordinates are menu pixels, with the paper at z=0 and positive y up. */
function traceInk(context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, word: Word, tolerance:number) {
  const [left, top, right, bottom] = word.box;
  const width = right - left, height = bottom - top;
  const rgba = context.getImageData(left, top, width, height).data;
  const density = Array.from({length:width * height}, (_, i) => 255 - rgba[4 * i + 1]);
  const threshold = 116;
  return contours().size([width, height]).contour(density, threshold).coordinates.map(rings => {
    const points = rings.map(ring => simplify(ring.slice(0,-1).map(([x,y]) => new T.Vector2(left+x,-top-y)),tolerance));
    const outline = new T.Shape(points[0]);
    outline.holes.push(...points.slice(1).map(hole => new T.Path(hole)));
    return outline;
  });
}

// Paper fibres, the beam and the brief glimpse of its sampling grid all use
// paper coordinates. They stay attached to the same ink at every aspect ratio.
const paperFragment = `
  varying vec2 page;
  uniform sampler2D sheet;
  uniform vec2 size;
  uniform vec2 anchor;
  uniform float daylight;
  uniform sampler2D shadow;
  uniform float reveal;
  uniform float separation;
  uniform float shadowStrength;
  uniform float trim;
  float noise(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float grain(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(noise(i),noise(i+vec2(1,0)),f.x),
               mix(noise(i+vec2(0,1)),noise(i+vec2(1)),f.x),f.y);
  }
  void main() {
    vec2 uv=vec2(page.x*trim,page.y);
    vec2 p=vec2(uv.x,1.-uv.y)*size;
    vec2 d=p-anchor;
    float across=d.y+.21*d.x;
    float wash=exp(-abs(across-9.)/72.-abs(d.x)/255.);
    float ribbon=exp(-abs(across)/7.5);
    float cut=exp(-abs(across)/.8);
    #ifdef DRAFT_PAPER
    float relief=1.;
    float textureAmount=.65;
    #else
    float fibre=grain(vec2(p.x*.39,p.y*2.7+sin(p.x*.19)));
    float tooth=grain(p*.83);
    float stipple=grain(p*4.);
    float textureAmount=clamp(1.-fwidth(p.y)*.15,0.,1.);
    float relief=1.+textureAmount*(.15*(tooth-.5)+.28*(fibre-.5)+.08*(stipple-.5));
    #endif
    vec2 pixel=abs(fract(p)-.5);
    float grid=smoothstep(.42,.5,max(pixel.x,pixel.y))*ribbon*textureAmount;
    vec3 light=vec3(.055,.038,.028)+daylight*vec3(.022,.019,.017)
      +wash*vec3(.65,.445,.25)+ribbon*vec3(.12,.38,.46)+cut*vec3(.35,.57,.65);
    #ifdef PORTRAIT
    // Bounced light from the desk keeps the whole sheet visible in portrait.
    light += vec3(.22,.17,.115) * (.88 + .38 * daylight + .12 * sin(p.y*.005));
    #endif
    float shade=texture2D(shadow,uv).a*(1.-smoothstep(reveal-4.,reveal+8.,p.y));
    vec2 stockUV=uv;
    #ifdef PORTRAIT
    // Continue the unprinted stock above the first row of the original menu.
    if (p.y<0.) stockUV.y=1.-abs(mod(-p.y,44.)-22.)/size.y;
    #endif
    vec3 color=texture2D(sheet,stockUV).rgb * mix(light,vec3(.61,.49,.35),separation*.78);
    gl_FragColor=vec4(color*relief*(1.-.21*grid)*(1.-shade*.8*shadowStrength),1.);
    #include <colorspace_fragment>
  }`;

export function createInkRelief(data: SceneData) {
  const world = new T.Scene();
  world.background = new T.Color(0x201917);
  const camera = new T.PerspectiveCamera(34,1,.5,3000);
  const {width,height} = data;
  const milk = data.words.find(word => word.text === 'दूध');
  if (!milk) return;
  const tea = data.words.find(word => word.text === 'चिया' && word.box[0] >= milk.box[2]
    && word.box[3] >= milk.box[1] && word.box[1] <= milk.box[3]);
  if (!tea) return;
  const words=data.words;
  const error=words.reduce((a,b)=>a.confidence<b.confidence?a:b);
  const low=data.quality==='low';
  const [left,top,right,bottom] = tea.box;
  const anchor = new T.Vector2((left+right)/2, (top+bottom)/2);
  const ctx = drawing(width,height);
  ctx.drawImage(data.image,0,0,width,height);
  const sheet = paperSurface(data.image,width,height);
  const stock=drawing(width,height);
  const clean=drawing(width,height);
  clean.fillStyle='white';
  clean.fillRect(0,0,width,height);
  clean.fillStyle='black';
  clean.font='80px Tiro, Georgia, serif';
  for(const word of words) printWord(clean,word);

  const geometry:T.BufferGeometry[]=[];
  const actors=words.map(word=>{
    const hero=word===tea || word===milk;
    const shapes=traceInk(word.confidence>=90?ctx:clean,word,low?.42:.20);
    const [l,t,r,b]=word.box;
    const cx=(l+r)/2,cy=(t+b)/2;
    const rise=Math.min(16,(b-t)*.48)*word.confidence/100;
    const solid=new T.ExtrudeGeometry(shapes,{depth:rise,bevelEnabled:hero && !low,
      bevelSegments:2,bevelSize:.24,bevelThickness:.32,curveSegments:1});
    solid.translate(-cx,cy,0);
    geometry.push(solid);

    // Integrate the projected silhouette of the extrusion along the grazing
    // light ray. The far end of the shadow receives the widest penumbra.
    const silhouette = new Path2D();
    for (const shape of shapes) {
      for (const contour of [shape,...shape.holes]) {
        const points = contour.getPoints();
        silhouette.moveTo(points[0].x,-points[0].y);
        for (const point of points.slice(1)) silhouette.lineTo(point.x,-point.y);
        silhouette.closePath();
      }
    }
    // Rasterize only the receiver beneath this word, including the penumbra.
    const [x0,y0,x1,y1] = word.box;
    const margin = 8;
    const x = Math.floor(x0 - 1.7*rise) - margin, y = y0-margin;
    const w = x1+margin-x, h = Math.ceil(y1+1.05*rise)+margin-y;
    const stamp=drawing(x1-x0+2,y1-y0+2);
    stamp.translate(1-x0,1-y0);
    stamp.fillStyle='#241713';
    stamp.fill(silhouette,'evenodd');
    const patch=drawing(w,h);
    // Accumulate contact and distant shadows separately; a single blur per
    // band gives the far edge a broader penumbra without per-stamp filters.
    for(let band=0;band<3;band++){
      const layer=drawing(w,h);
      layer.globalAlpha=.28;
      for(let i=0;i<8;i++){
        const z=rise*(band*8+i)/23;
        layer.drawImage(stamp.canvas,x0-1-x-z*1.7,y0-1-y+z*1.05);
      }
      patch.filter='blur('+(0.35+rise*.115*(band+.5)/3)+'px)';
      patch.drawImage(layer.canvas,0,0);
    }
    stock.drawImage(patch.canvas,x,y);
    return {word,cx,cy,hero};
  });
  const batch=batchWords(geometry,words.map(w=>w.confidence<90),low);
  world.add(batch.mesh);
  const shadow=new T.CanvasTexture(stock.canvas);
  const printLeft=Math.min(...words.map(w=>w.box[0]));
  const printRight=Math.max(...words.map(w=>w.box[2]));
  const printTop=Math.min(...words.map(w=>w.box[1]));
  const paperWidth=Math.min(width,printRight+80);
  const proofOffset=paperWidth+20;
  const margin=125;
  const desk=makeDesk(paperWidth,height,margin);
  world.add(desk);

  const material = new T.ShaderMaterial({
    defines:low?{DRAFT_PAPER:1}:{},
    vertexShader:`
      varying vec2 page;
      uniform float margin;
      uniform vec2 size;
      void main() {
        page=uv;
        vec3 point=position;
        #ifdef PORTRAIT
        float extra=uv.y*margin;
        page.y+=extra/size.y;
        point.y+=extra;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
      }`,
    fragmentShader:paperFragment,
    uniforms:{margin:{value:margin},sheet:{value:sheet},size:{value:new T.Vector2(width,height)},anchor:{value:anchor.clone()},daylight:{value:0},shadow:{value:shadow},trim:{value:paperWidth/width},reveal:{value:0},separation:{value:0},shadowStrength:{value:1}}
  });
  const plane = new T.PlaneGeometry(paperWidth,height);
  const page = new T.Mesh(plane,material);
  page.position.set(paperWidth/2,-height/2,-.35);
  page.renderOrder=-1;
  world.add(page);
  const [ex,ey,er,eb]=error.box;
  const errorX=(ex+er)/2,errorY=(ey+eb)/2;
  const marks:T.Vector3[]=[];
  for(let x=ex;x<er;x+=5) marks.push(new T.Vector3(x,-eb-4,2),new T.Vector3(x+3,-eb-4,2));
  const underline=new T.LineSegments(new T.BufferGeometry().setFromPoints(marks),new T.LineBasicMaterial({color:0xffb760}));
  underline.frustumCulled=false;
  world.add(underline);
  // A proofreader's marginal note follows the failed word through the fall.
  const note=drawing(240,96);
  note.fillStyle='#40291c';
  note.font='bold 66px Georgia, serif';
  note.fillText(error.confidence+'%',6,70);
  const noteTexture=new T.CanvasTexture(note.canvas);
  noteTexture.colorSpace=T.SRGBColorSpace;
  const noteMaterial=new T.MeshBasicMaterial({map:noteTexture,transparent:true,depthWrite:false});
  const noteMesh=new T.Mesh(new T.PlaneGeometry(58,23),noteMaterial);
  noteMesh.frustumCulled=false;
  world.add(noteMesh);
  let viewportW=1,viewportH=1;
  let copyBottom=0, controlsTop=1, phone=false;
  const projected = new T.Vector3();
  const target=new T.Vector3(),direction=new T.Vector3();

  function seek(seconds:number) {
    const f=frameAt(seconds);
    const aspect=viewportW/viewportH;
    const scan=T.MathUtils.lerp(anchor.y,errorY+18,f.sweep);
    material.uniforms.anchor.value.set(T.MathUtils.lerp(anchor.x,errorX,f.sweep),scan);
    // Carry the finished proof off the right edge as the camera returns.
    // Raise the opening ink again only after the proof is out of view.
    const backToInk = f.proofExit === 1;
    const settle=phone ? f.portraitSettle : f.settle;
    const proof=backToInk ? 0 : settle;
    const offset = proof*proofOffset*(1+.42*f.proofExit);
    material.uniforms.reveal.value=(backToInk?anchor.y:scan)+36;
    material.uniforms.separation.value=settle*(1-f.proofExit);
    material.uniforms.shadowStrength.value=backToInk ? f.returnInk : 1-proof;
    batch.setSeparation(proof);
    for(const [i,{word,cx,cy,hero}] of actors.entries()) {
      const mesh=batch.poses[i];
      const crossed=backToInk ? (hero ? f.returnInk : 0) :
        hero || f.proofExit > 0 ? 1 : T.MathUtils.smoothstep(scan+36-cy,0,24);

      const shown=crossed>.002?1:0;
      mesh.scale.set(shown,shown,Math.max(.002,crossed));
      mesh.position.set(cx+offset,-cy,crossed>.002 ? (backToInk ? f.returnInk : 1+proof*20) : -40);
      mesh.rotation.z=word.confidence<90 ? (1-proof)*crossed*.055*Math.sin(f.elapsed*11+cy) : 0;
      mesh.rotation.x=word===error ? .85*crossed*(1-f.fall) : 0;
      if(word===error){
        mesh.position.z+=Math.sin(mesh.rotation.x)*(eb-ey)/2;
        mesh.position.y+=(eb-ey)*1.3*f.mark*(1-proof);
      }
      mesh.updateMatrix();
    }
    underline.scale.setScalar(!backToInk && f.mark>.02?1:0);
    const slip=(eb-ey)*1.3*f.mark*(1-proof);
    underline.position.set(offset,slip,proof*20);
    noteMesh.position.set(er+34,-errorY+slip,1);
    noteMaterial.opacity=backToInk ? 0 : f.mark*(1-proof);
    noteMesh.scale.setScalar(noteMaterial.opacity>.01?1:0);
    if (phone) {
      // Look along the card toward its heading. As the ink separates, track
      // the proof across the desk, keeping the failed footer in the frame.
      target.set(paperWidth*(.46+.035*f.track)+offset*.84*proof*(1-f.proofExit),
        -height*(.4+.16*f.sweep), 4);
      direction.set(-.19+.16*f.pullback, -.98+.63*f.pullback,
        .65-.36*f.sweep+.66*f.pullback).normalize();
      camera.position.copy(target).addScaledVector(direction, 1190+280*f.pullback);
      camera.lookAt(target);
      camera.clearViewOffset();
      camera.aspect=aspect;
      camera.zoom=1;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      // Fit the printed area in the space below the copy. Perspective lets
      // the near end of the card extend beyond the frame during the opening.
      const projectY=(x:number,y:number,z:number)=>projected.set(x,y,z).project(camera).y;
      const visibleOffset=offset*(1-f.proofExit);
      // The printed face rises by at most 16 units, on a baseline lifted
      // by another 21 when the proof settles beside the paper.
      const high=Math.max(projectY(printLeft,-printTop,38),projectY(printRight+visibleOffset,-printTop,38));
      const depth=height*(.40+.59*f.sweep);
      const low=Math.min(projectY(0,-depth,0),projectY(paperWidth+visibleOffset,-depth,0));
      const gutter=7;
      const room=Math.max(1,controlsTop-copyBottom-2*gutter);
      const fitHeight=2*room/(viewportH*(high-low));
      const fitWidth=(2*Math.tan(T.MathUtils.degToRad(camera.fov/2))*aspect*
        camera.position.distanceTo(target))/(paperWidth*(.64+.87*f.pullback));
      camera.zoom=Math.min(fitWidth,fitHeight);
      const projectedTop=(1-high*camera.zoom)*viewportH/2;
      camera.setViewOffset(viewportW,viewportH,0,projectedTop-copyBottom-gutter,viewportW,viewportH);
    } else {
      camera.zoom=1;
      const narrow=aspect<.85;
      const portraitWide=narrow ? f.portraitWide : 0;
      const nearWidth=narrow ? T.MathUtils.lerp(158,400,portraitWide) : Math.max(213,aspect*128);
      const wideWidth=Math.max((proofOffset+paperWidth)*(narrow ? 1.18 : 1.65),height*aspect*1.22);
      const viewWidth=T.MathUtils.lerp(nearWidth*(1+.92*f.widen),wideWidth,f.pullback)*(1-.20*f.glide);
      const distance=viewWidth/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2))*aspect);
      const nearX=T.MathUtils.lerp(anchor.x+26*f.track,errorX+9,f.sweep);
      const nearY=T.MathUtils.lerp(anchor.y-4*f.track,errorY-8,f.sweep);
      target.set(T.MathUtils.lerp(nearX+27*portraitWide,proofOffset-35,f.pullback),
        -T.MathUtils.lerp(nearY+42*portraitWide,height*(.5+.18*f.glide),f.pullback),7);
      direction.set(-.33+.29*f.pullback+.15*portraitWide,
        -.82+.65*f.pullback+.27*portraitWide,.57+.42*f.pullback+.24*portraitWide).normalize();
      camera.position.copy(target).addScaledVector(direction,distance);
      camera.lookAt(target);
      const focusY=T.MathUtils.clamp((copyBottom+controlsTop)/(2*viewportH),.50,.68);
      camera.setViewOffset(viewportW,viewportH,-viewportW*(narrow ? .04 : .19),
        -viewportH*(narrow ? focusY-.5 : -.015),viewportW,viewportH);
    }
    camera.updateProjectionMatrix();
  }
  camera.far=10000;
  return {world,camera,seek,resize(w:number,h:number,framing?:{top:number;bottom:number}){
      viewportW=w;viewportH=h;
      const portrait=w<=650 && w<=h;
      if (portrait!==phone) {
        phone=portrait;
        if (phone) material.defines.PORTRAIT=1;
        else delete material.defines.PORTRAIT;
        material.needsUpdate=true;
      }
      desk.visible=phone;
      copyBottom=framing?.top ?? h*.30;
      controlsTop=framing?.bottom ?? h*.87;
    },
    setTheme(dark:boolean){
      material.uniforms.daylight.value=dark?0:1;
      desk.material.uniforms.daylight.value=dark?0:1;
    },
    dispose(){
      desk.material.dispose();desk.geometry.dispose();
      batch.dispose();plane.dispose();underline.geometry.dispose();
      material.dispose();underline.material.dispose();
      noteMesh.geometry.dispose();noteMaterial.dispose();noteTexture.dispose();
      sheet.dispose();shadow.dispose();
    }};
}
