import * as T from 'three';

/** The desk and the paper share coordinates so the grain, lamp and cast
 * shadow stay in place as the portrait camera travels along the menu. */
export function makeDesk(width: number, height: number, margin: number) {
  const material = new T.ShaderMaterial({
    uniforms: { daylight: { value: 0 }, pageSize: { value: new T.Vector2(width, height + margin) }, margin: { value: margin }, horizon: { value: new T.Color(0x201917) } },
    vertexShader: `
      varying vec2 desk;
      void main() {
        desk = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float daylight, margin;
      uniform vec2 pageSize;
      uniform vec3 horizon;
      varying vec2 desk;
      float hash(vec2 p) { return fract(sin(dot(p,vec2(27.17,193.91)))*45863.32); }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
      }
      void main() {
        vec2 p=desk;
        float grainAxis=p.y+.21*p.x+18.*sin(p.x*.0033)+43.*noise(p*.0021);
        float bands=noise(vec2(p.x*.0018,grainAxis*.054));
        float pores=noise(vec2(p.x*.017,grainAxis*.55));
        float rings=sin(grainAxis*.12+2.*bands);
        float fibre=clamp(1.-fwidth(grainAxis)*.14,0.,1.);
        vec3 grain=vec3(.196,.116,.076)*(1.+.30*(bands-.5)+.031*rings
                                              +fibre*.32*(pores-.5));
        vec2 fromLamp=(p-vec2(450.,150.))/vec2(510.,740.);
        float lamp=exp(-dot(fromLamp,fromLamp));
        vec3 color=grain*(.32+.19*daylight+lamp*(.99+.38*daylight));
        // The raised sheet casts a wider shadow on the side away from the lamp.
        vec2 edge=abs(p-vec2(pageSize.x*.5-12.,-pageSize.y*.5+margin-9.))-pageSize*.5;
        float shadow=exp(-length(max(edge,0.))/11.);
        float distanceFade=smoothstep(1700.,5200.,length(p));
        gl_FragColor=vec4(mix(color*(1.-shadow*.67),horizon,distanceFade),1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(30000, 30000), material);
  mesh.position.z = -12;
  mesh.renderOrder = -2;
  return mesh;
}
