// 鬥氣：畫在大名身後的一層，範圍比人物大。每格取人物當下的輪廓，氣焰沿著身體和刀往上竄，所以動作怎麼變都貼身。
// 借用選大名那塊共用的 WebGL 畫布，畫完貼到自己的小畫布上，不另外開 WebGL
window.makeAura = (view, box, { hue = [[.10, .16, .62], [.30, .62, 1.], [.88, .97, 1.]], floor = 1452 / 1536 } = {}) => {
  const R = [-.5, -.34, 2, 1.36], WIDE = 380, SW = 96, SH = 144, S = { u: 0, end: -1, on: false };          // R：以人物的框為 1，左、上、寬、高
  const cv = Object.assign(document.createElement('canvas'), { className: 'aura' }), x = cv.getContext('2d'), sil = Object.assign(document.createElement('canvas'), { width: SW, height: SH }), sx = sil.getContext('2d'); box.before(cv);
  let kit = null;
  const VS = `#version 300 es
in vec2 aPosition;out vec2 p;uniform vec4 rect;uniform vec2 part;void main(){p=rect.xy+vec2(aPosition.x,1.-aPosition.y)*rect.zw;gl_Position=vec4(aPosition*part*2.-1.,0.,1.);}`;
  const FS = `#version 300 es
precision highp float;in vec2 p;out vec4 o;uniform sampler2D uTexture;uniform vec4 rect;uniform float u,k,ground;uniform vec3 deep,main_,core;
float h(vec2 q){q=fract(q*vec2(.1031,.1137)+.17);q+=dot(q,q.yx+33.33);return fract((q.x+q.y)*q.x*7.31);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 q){return n(q)*.55+n(q*2.07+3.1)*.29+n(q*4.3+7.7)*.16;}
float body(vec2 q,float l){vec2 e=step(vec2(0.),q)*step(q,vec2(1.,ground));return textureLod(uTexture,q,l).a*e.x*e.y;}
void main(){
  float burst=exp(-u*3.2),side=p.x-.5,tall=.30+.34*burst;                       // 剛爆發時竄得最高
  vec2 w=vec2(fb(vec2(p.x*7.,p.y*5.+u*3.1))-.5,fb(vec2(p.x*9.+5.,p.y*4.+u*2.3))-.5);
  float m=0.,halo=0.,j0=h(gl_FragCoord.xy);
  for(int i=0;i<26;i++){float s=(float(i)+j0*step(.5,float(i)))/26.;vec2 q=p+vec2(w.x*.16*s-side*.30*s,s*tall*(.75+w.y*.8));q.x-=sin(p.y*11.+u*5.)*.012*s;m=max(m,min(1.,body(q,2.+s*2.4)*(1.12+s*1.7))*pow(1.-s,.8));}
  for(int i=0;i<10;i++){float a=float(i)*.6283;halo+=body(p+vec2(cos(a)*1.5,sin(a))*(.045+.02*float(i&1)),1.5);}halo*=.1;
  float lick=fb(vec2(p.x*11.+w.x*2.,p.y*4.6+u*4.2)),thin=fb(vec2(p.x*27.,p.y*6.+u*6.5));          // 往上流的火舌和細絲
  float f=smoothstep(.34,1.,m*1.05+(lick-.5)*1.25*(1.15-m*.6)),hot=smoothstep(.62,1.12,m+(thin-.5)*.9);
  vec3 c=deep*f*.9+main_*f*f*(.55+.5*lick)+core*hot*f*.75+main_*halo*.42;float a=f*.42+hot*f*.35;
  // 爆發的一圈氣浪：從臉前往外推，越遠越淡
  vec2 g=(p-vec2(.5,.30))*vec2(1.,1.5);float r=length(g),q=u*1.9,ring=smoothstep(.10,0.,abs(r-q)+(fb(g*9.)-.5)*.05)*exp(-u*4.2);c+=mix(main_,core,.4)*ring*.8;a+=ring*.2;
  // 被捲上去的光點
  for(int j=0;j<2;j++){float z=20.+float(j)*13.;vec2 q2=vec2((p.x+sin(p.y*9.+u*2.+float(j))*.012)*z,p.y*z*1.1),v=vec2(floor(q2.x),0.);float e=h(vec2(v.x,float(j)*9.+2.));q2.y+=u*(7.+e*12.)+e*40.;v.y=floor(q2.y);float t=h(v+float(j)*31.);if(t>.90){vec2 d=(fract(q2)-vec2(.3+.4*e,.5))*vec2(1.,.75);float near=smoothstep(.62,.12,abs(side));float b=pow(smoothstep(.22,0.,length(d)),1.6)*near*(.5+.5*sin(u*17.+t*90.))*smoothstep(ground,.7,p.y);c+=mix(main_,core,t)*b*1.1;a+=b*.3;}}
  float dark=smoothstep(.95,.1,length((p-vec2(.5,.45))*vec2(1.,.95)))*.6;a=max(a,dark);                    // 身後壓暗，氣焰才亮得起來
  vec2 b=(p-rect.xy)/rect.zw;float rim=smoothstep(0.,.16,b.x)*smoothstep(1.,.84,b.x)*smoothstep(0.,.12,b.y)*smoothstep(1.02,.90,p.y);
  c=1.-exp(-c*1.35);o=vec4(c,clamp(max(a,max(c.r,max(c.g,c.b))*.92),0.,1.))*rim*k;}`;
  const make = () => {
    const f = 'f32', v3 = a => ({ value: new Float32Array(a), type: 'vec3<f32>' }), tex = PIXI.Texture.from(new PIXI.CanvasSource({ resource: sil, scaleMode: 'linear', autoGenerateMipmaps: true, alphaMode: 'premultiply-alpha-on-upload' }));
    const ug = new PIXI.UniformGroup({ rect: { value: new Float32Array(R), type: 'vec4<f32>' }, part: { value: new Float32Array(2), type: 'vec2<f32>' }, u: { value: 0, type: f }, k: { value: 0, type: f }, ground: { value: floor, type: f }, deep: v3(hue[0]), main_: v3(hue[1]), core: v3(hue[2]) });
    const geometry = new PIXI.MeshGeometry({ positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), uvs: new Float32Array(8), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
    const shader = PIXI.Shader.from({ gl: { vertex: VS, fragment: FS, name: 'aura' }, resources: { aura: ug, uTexture: tex.source, uSampler: tex.source.style } }), root = new PIXI.Container(), mesh = root.addChild(new PIXI.Mesh({ geometry, shader, texture: tex }));
    mesh.blendMode = 'normal'; return { ug, tex, root, geometry, shader };
  };
  const place = () => { const a = box.getBoundingClientRect(), b = box.parentElement.getBoundingClientRect(); Object.assign(cv.style, { left: a.left - b.left + R[0] * a.width + 'px', top: a.top - b.top + R[1] * a.height + 'px', width: R[2] * a.width + 'px', height: R[3] * a.height + 'px' }); };
  const show = v => { cv.style.opacity = +v; };
  // 強度：0.12 秒衝到頂，之後微微起伏；收的時候 1.3 秒淡掉
  const power = () => (S.u < .12 ? S.u / .12 : 1) * (.93 + .07 * Math.sin(S.u * 9) * Math.sin(S.u * 5.3)) * (S.end < 0 ? 1 : Math.max(0, 1 - (S.u - S.end) / 1.3) ** 1.4);
  const draw = src => {
    kit ??= make(); const c = view.canvas, w = Math.min(WIDE, c.width), h = Math.min(Math.round(w * R[3] * 1.5 / R[2]), c.height), U = kit.ug.uniforms; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    sx.globalCompositeOperation = 'copy'; sx.imageSmoothingQuality = 'medium'; sx.drawImage(src, 0, 0, SW, SH); kit.tex.source.update(); U.part[0] = w / c.width; U.part[1] = h / c.height; U.u = S.u; U.k = S.on ? power() : 0;
    view.renderer.render({ container: kit.root, clear: true }); x.globalCompositeOperation = 'copy'; x.drawImage(c, 0, c.height - h, w, h, 0, 0, w, h);
  };
  return {
    state: S, canvas: cv, warm: src => { place(); draw(src); }, burst() { Object.assign(S, { u: 0, end: -1, on: true }); place(); show(1); }, fade() { if (S.on && S.end < 0) S.end = S.u; }, place,
    tick(dt, src) { if (!S.on) return; S.u += dt; if (S.end >= 0 && S.u - S.end > 1.3) return this.off(); show(1); draw(src); }, hide() { if (S.on) show(0); },                       // 切去看別人時先藏起來，回來接著演
    off() { S.on = false; show(0); cv.width = cv.height = 0; }, drop() { this.off(); if (kit) { kit.root.destroy({ children: true }); kit.geometry.destroy(); kit.shader.destroy(); kit.tex.destroy(true); kit = null; } } };
};
