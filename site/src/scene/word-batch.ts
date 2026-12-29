import * as T from 'three';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

/** Each word has one rigid pose. Share the vertex buffers and the light
 * calculation across the entire reading, including counters and side walls. */
export function batchWords(solids:T.BufferGeometry[],unsure:boolean[],low:boolean) {
  const poses=solids.map(()=>new T.Object3D());
  for(const [index,solid] of solids.entries()) {
    const count=solid.attributes.position.count;
    solid.deleteAttribute('uv');
    solid.setAttribute('wordIndex',new T.Float32BufferAttribute(new Float32Array(count).fill(index),1));
    solid.setAttribute('uncertain',new T.Float32BufferAttribute(new Float32Array(count).fill(+unsure[index]),1));
  }
  const triangles=mergeGeometries(solids)!;
  const geometry=mergeVertices(triangles);
  triangles.dispose();
  solids.forEach(s=>s.dispose());
  if(low){
    const n=new T.Vector3();
    const lamp=new T.Vector3(1.7,1.05,1).normalize();
    const sky=new T.Vector3(-.65,.2,1).normalize();
    const half=sky.clone().add(new T.Vector3(-.33,-.82,.57).normalize()).normalize();
    const colors=new Float32Array(geometry.attributes.normal.count*3);
    const face=new T.Color(),side=new T.Color(.25,.135,.072),glint=new T.Color(.36,.65,.75);
    for(let i=0;i<colors.length/3;i++){
      n.fromBufferAttribute(geometry.attributes.normal,i);
      const cap=T.MathUtils.smoothstep(n.z,.45,.97);
      if(geometry.attributes.uncertain.getX(i))face.setRGB(.98,.43,.11);
      else face.setRGB(.15,.34,.4);
      face.lerp(side,1-cap).multiplyScalar(.45+.85*Math.max(0,n.dot(lamp))+.36*Math.max(0,n.dot(sky)));
      const shine=Math.max(0,n.dot(half))**12;
      face.r+=glint.r*shine;face.g+=glint.g*shine;face.b+=glint.b*shine;
      face.toArray(colors,i*3);
    }
    geometry.setAttribute('bakedTint',new T.Float32BufferAttribute(colors,3));
  }
  const material=new T.ShaderMaterial({
    defines:low?{BAKED_LIGHT:1}:{},
    uniforms:{poses:{value:poses.map(p=>p.matrix)},settled:{value:0}},
    vertexShader:`
      uniform mat4 poses[${poses.length}];
      uniform float settled;
      attribute float wordIndex, uncertain;
      #ifdef BAKED_LIGHT
      attribute vec3 bakedTint;
      #endif
      varying vec3 tint;
      void main(){
        mat4 pose=poses[int(wordIndex)];
        vec3 p=(pose*vec4(position,1.)).xyz;
        #ifdef BAKED_LIGHT
        tint=mix(bakedTint,vec3(.96,.82,.62),settled*(1.-uncertain)*max(0.,normal.z));
        #else
        vec3 n=normalize(mat3(pose)*normal);
        vec3 sun=normalize(vec3(1.7,1.05,1.));
        vec3 sky=normalize(vec3(-.65,.2,1.));
        vec3 eye=normalize(cameraPosition-p);
        float face=smoothstep(.45,.97,normal.z);
        vec3 top=mix(vec3(.15,.34,.40),vec3(.96,.82,.62),settled);
        top=mix(top,vec3(.98,.43,.11),uncertain);
        vec3 metal=mix(vec3(.25,.135,.072),top,face);
        vec3 reflected=vec3(.36,.65,.75)*pow(max(0.,dot(n,normalize(eye+sky))),12.);
        tint=metal*(.45+.85*max(0.,dot(n,sun))+.36*max(0.,dot(n,sky)))+reflected;
        #endif
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 tint;
      void main(){gl_FragColor=vec4(tint,1.);
      #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  return {mesh,poses,setSeparation(value:number){material.uniforms.settled.value=value;},
    dispose(){geometry.dispose();material.dispose();}};
}
