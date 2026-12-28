import{n as e,r as t,t as n}from"./main-DxX1eoJS.js";import{O as r,T as i,a,h as o,k as s,m as c,n as l,p as u,v as d,w as f}from"./math-pCKHXGc9.js";function p(e,t,n){if(e<=0||t<=0)return{width:0,height:0};let r=Math.min(n,3,1200/Math.max(e,t),Math.sqrt(1e6/(e*t)));return{width:Math.round(e*r),height:Math.round(t*r)}}var m=class{worker;timer;canceled=!1;constructor(e,t,n,r,i){this.timer=setTimeout(async()=>{let a=[];try{this.timer=setTimeout(()=>this.cancel(),6e3);let o=[];for(let{picture:n,...r}of t.draws){if(!n){o.push(r);continue}let t=e.sources.get(n.texture);if(!t)return this.cancel();let i=await createImageBitmap(t,{imageOrientation:`flipY`,premultiplyAlpha:`none`});if(a.push(i),this.canceled)return;o.push({...r,picture:{...n,texture:i}})}let s=new Worker(new URL(`/remakelive-studio/landing/landing-assets/still-worker-6IeechdT.js`,``+import.meta.url),{type:`module`});this.worker=s,s.onerror=e=>{e.preventDefault(),this.cancel()},s.onmessageerror=()=>this.cancel(),s.onmessage=({data:e})=>{try{!this.canceled&&e&&e.width===n&&e.height===r&&i(e)}finally{e?.close(),this.cancel()}},s.postMessage({width:n,height:r,shot:t.shot,draws:o},a)}catch{this.cancel()}finally{for(let e of a)e.close()}},450)}cancel(){this.canceled=!0,clearTimeout(this.timer),this.timer=void 0,this.worker?.terminate(),this.worker=void 0}},h=5e6;function g(e,t,n,r,i){let a=Math.max(1,e,t),o=Math.max(1,e*t),s=r?800/a:Math.min(4096/a,Math.sqrt(h/o)),c=Math.min(n,3,s);if(i===void 0)return c;let l=Math.min(c,r?1.125:2),u=r?l*.68:Math.min(1.25,l*.8);return Math.max(u,l*i)}var _=class{quality=1;slow=0;trial=0;sample(e){if(e<=0)return this.quality;let t=Math.min(5,Math.max(1,Math.floor(e/.05)));if(this.trial+=t,e>1/42&&(this.slow+=t),this.trial>=20&&this.slow>this.trial*.7)this.quality=Math.max(.5,this.quality-.25);else if(this.trial>=60)this.slow<this.trial*.1&&(this.quality=Math.min(1,this.quality+.25));else return this.quality;return this.trial=this.slow=0,this.quality}},v=16383,y=e=>e>>>1^-(e&1),b=new Int8Array(196608),x=new Uint8Array(65536);function S(e,t){let n=e*256+t,r=n*3;if(x[n])return r;let i=e/127.5-1,a=t/127.5-1,o=1-Math.abs(i)-Math.abs(a);o<0&&([i,a]=[(1-Math.abs(a))*Math.sign(i||1),(1-Math.abs(i))*Math.sign(a||1)]);let s=127/Math.hypot(i,a,o);return b[r]=i*s,b[r+1]=a*s,b[r+2]=o*s,x[n]=1,r}function C(e){let t=new Uint8Array(e),n=new DataView(e).getUint32(0,!0),i=JSON.parse(new TextDecoder().decode(t.subarray(4,4+n))),a=i.reduce((e,t)=>e+t.vertices,0),o=0,s=0;for(let e of i){let t=e.motion??0,n=e.motionVertices??0;if(!Number.isSafeInteger(t)||t<0||t%3||t!==0&&t>=e.indices||!Number.isSafeInteger(n)||n<0||n>t)throw Error(`Invalid motion mesh`);o+=n,s+=t}if(o*16+s>t.length-4-n)throw Error(`Invalid motion size`);let c=new(a+o<=65535?Uint16Array:Uint32Array)(i.reduce((e,t)=>e+t.indices,0)+s),l=new ArrayBuffer((a+o)*16),u=new DataView(l),d=new Map,f=4+n,p=0,m=0;for(let e of i){let n=0;for(let r=0;r<e.indices;r++){let e=0,i=0,a;do a=t[f++],e|=(a&127)<<i,i+=7;while(a>127);c[p+r]=m+n-e,e===0&&n++}let i=e.vertices,a=e=>t.subarray(f+e*i,f+(e+1)*i),[o,s,l,h,g,_]=[a(0),a(1),a(2),a(3),a(4),a(5)],[v,x,C]=[a(6),a(7),a(8)],[w,T,E,D,O,k]=[0,0,0,0,0,0],A=0;for(let[t,n,r]of e.parts){let e=parseInt(n.slice(1),16);for(let n=A+t;A<n;A++){w+=y(o[A]|s[A]<<8),T+=y(l[A]|h[A]<<8),E+=y(g[A]|_[A]<<8),D=D+v[A]&255,O=O+x[A]&255,k=k+C[A]&255;let t=S(D,O),n=(m+A)*16;u.setUint16(n,w,!0),u.setUint16(n+2,T,!0),u.setUint16(n+4,E,!0),u.setUint8(n+6,r),u.setUint8(n+7,k),u.setInt8(n+8,b[t]),u.setInt8(n+9,b[t+1]),u.setInt8(n+10,b[t+2]),u.setUint8(n+12,e>>16),u.setUint8(n+13,e>>8&255),u.setUint8(n+14,e&255)}}d.set(e.name,{name:e.name,first:p,count:e.indices,min:r(...e.min),size:r(...e.size)}),f+=i*9,p+=e.indices,m+=i}let h=0;for(let e of i){if(e.motion){let n=e.motionVertices??0,r=n?m:h;if(n){let e=f+n*16;if(e>t.length)throw Error(`Truncated motion vertices`);new Uint8Array(l,m*16,e-f).set(t.subarray(f,e)),f=e,m+=n}let i=d.get(e.name);i.motion={...i,first:p,count:e.motion};let a=0;for(let i=0;i<e.motion;i++){let i=0,o=0;for(;;){if(f>=t.length||o>21)throw Error(`Invalid motion payload`);let e=t[f++];if(i|=(e&127)<<o,e<128)break;o+=7}if(a+=y(i),a<0||a>=(n||e.vertices))throw Error(`Invalid motion index`);c[p++]=r+a}}h+=e.vertices}if(f!==t.length)throw Error(`Unexpected model payload size`);return{meshes:d,vertices:l,indices:c}}async function w(e){let t=await fetch(e,{priority:`low`});if(!t.ok||!t.body)throw Error(`${e}: ${t.status}`);let n=t.body.pipeThrough(new DecompressionStream(`gzip`));return C(await new Response(n).arrayBuffer())}async function T(e){if(typeof Worker!=`function`)return w(e);let t,n;try{t=new Worker(new URL(`/remakelive-studio/landing/landing-assets/model-worker-D3iF5OvI.js`,``+import.meta.url),{type:`module`});let r=t;return await new Promise((t,i)=>{r.onmessage=e=>{`error`in e.data?i(Error(e.data.error)):t(e.data)},r.onerror=()=>i(Error(`Model worker failed`)),r.onmessageerror=()=>i(Error(`Model worker message failed`)),n=setTimeout(()=>i(Error(`Model worker timed out`)),3e4),r.postMessage(new URL(e,location.href).href)})}catch{return w(e)}finally{clearTimeout(n),t?.terminate()}}var E=12288,D=16/Uint16Array.BYTES_PER_ELEMENT,O=64,k=class{key=new Float32Array(28);width=0;height=0;count=-1;buffer;changed(e,t,n,r,i){let{key:a}=this,o=r!==this.width||i!==this.height;for(let t=0;t<16;t++)o||=a[t]!==e[t],a[t]=e[t];for(let e=0;e<12;e++)o||=a[e+16]!==t[n+e],a[e+16]=t[n+e];return this.width=r,this.height=i,o}},A=class{pack;vertices;ranges=new WeakMap;xy;flags;indices=new Uint16Array;constructor(e){this.pack=e,this.vertices=new Uint16Array(e.vertices);let t=e.vertices.byteLength/16;this.xy=new Float64Array(t*2),this.flags=new Uint8Array(t)}range(e){let t=this.ranges.get(e);if(!t){let n=1/0,r=-1;for(let t=e.first;t<e.first+e.count;t++){let e=this.pack.indices[t];n=Math.min(n,e),r=Math.max(r,e)}t={first:n,end:r+1,camera:new k,light:new k},this.ranges.set(e,t),e.count>this.indices.length&&(this.indices=new Uint16Array(e.count))}return t}};function j(e,{min:t,size:n},r,i,a){let o=Math.fround(t.x),s=Math.fround(t.y),c=Math.fround(t.z),l=Math.fround(n.x/v),u=Math.fround(n.y/v),d=Math.fround(n.z/v),f=Math.abs(o)+Math.abs(l)*v,p=Math.abs(s)+Math.abs(u)*v,m=Math.abs(c)+Math.abs(d)*v,h=e=>Math.abs(i[e])*f+Math.abs(i[e+1])*p+Math.abs(i[e+2])*m+Math.abs(i[e+3]),g=h(a),_=h(a+4),y=h(a+8),b=1;for(let t=0;t<4;t++){let n=r[t],f=r[t+4],p=r[t+8],m=r[t+12],h=n*i[a]+f*i[a+4]+p*i[a+8],v=n*i[a+1]+f*i[a+5]+p*i[a+9],x=n*i[a+2]+f*i[a+6]+p*i[a+10];e[t]=h*l,e[t+4]=v*u,e[t+8]=x*d,e[t+12]=h*o+v*s+x*c+n*i[a+3]+f*i[a+7]+p*i[a+11]+m,b=Math.max(b,Math.abs(n)*g+Math.abs(f)*_+Math.abs(p)*y+Math.abs(m))}return b*2e-6}function M({vertices:e,xy:t,flags:n},{first:r,end:i},a,o,s,c){let l=1/0,u=2*c;for(let c=r,d=r*D;c<i;c++,d+=D){let r=e[d],i=e[d+1],f=e[d+2],p=r*a[3]+i*a[7]+f*a[11]+a[15],m=r*a[0]+i*a[4]+f*a[8]+a[12],h=r*a[1]+i*a[5]+f*a[9]+a[13],g=r*a[2]+i*a[6]+f*a[10]+a[14];if(Math.max(Math.abs(m),Math.abs(h),Math.abs(g))>=p-u){let e=p+u;n[c]=O|Number(m<-e)|Number(m>e)<<1|Number(h<-e)<<2|Number(h>e)<<3|Number(g<-e)<<4|Number(g>e)<<5;continue}n[c]=0,l=Math.min(l,p);let _=.5/p;t[c*2]=m*_*o,t[c*2+1]=h*_*s}return Math.max(o,s)*c/(l-c)}function N({xy:e,flags:t,pack:n,indices:r},i,a){let o=n.indices,s=2*a,c=2*s*s,l=0;for(let n=i.first;n<i.first+i.count;n+=3){let i=o[n],a=o[n+1],u=o[n+2],d=t[i],f=t[a],p=t[u];if(d|f|p){if(d&f&p&63)continue}else{let t=e[2*i],n=e[2*i+1],r=e[2*a]-t,o=e[2*a+1]-n,l=e[2*u]-t,d=e[2*u+1]-n,f=s*(Math.abs(r)+Math.abs(o)+Math.abs(l)+Math.abs(d))+c;if(r*d-o*l<-f)continue}r[l++]=i,r[l++]=a,r[l++]=u}return l}var P=class{gl;packs=new WeakMap;transform=new Float64Array(16);subpixel;camera;light;width=0;height=0;shadowSize=0;constructor(e){this.gl=e,this.subpixel=2**-(e.getParameter(e.SUBPIXEL_BITS)||4)}suspend(){this.camera=this.light=void 0}update(e,t,n,r,i){this.camera=e,this.light=t,this.width=n,this.height=r,this.shadowSize=i}draw({pack:e,mesh:t,glass:n},r,i,a,o,s=t){let c=a?this.light:this.camera;if(!c||n||s.count<E||e.vertices.byteLength>0xffff0)return!1;let{gl:l}=this,u=this.packs.get(e);u||(u=new A(e),this.packs.set(e,u));let d=u.range(s),f=a?d.light:d.camera,p=a?this.shadowSize:this.width,m=a?this.shadowSize:this.height,h=f.changed(c,r,i,p,m);if(h){let e=j(this.transform,s,c,r,i),t=M(u,d,this.transform,p,m,e);f.count=N(u,s,t+this.subpixel)}if(f.count<0||f.count===s.count)return!1;if(!f.count)return!0;f.buffer??=l.createBuffer(),l.bindBuffer(l.ELEMENT_ARRAY_BUFFER,f.buffer);try{h&&l.bufferData(l.ELEMENT_ARRAY_BUFFER,u.indices,l.STREAM_DRAW,0,f.count),l.drawElementsInstanced(l.TRIANGLES,f.count,l.UNSIGNED_SHORT,0,1)}finally{l.bindBuffer(l.ELEMENT_ARRAY_BUFFER,o)}return!0}},F=e=>`
  const vec2 DISK[TAPS] = vec2[TAPS](
    ${Array.from({length:e},(t,n)=>{let r=Math.sqrt((n+.5)/e),i=n*2.39996323;return`vec2(${(r*Math.cos(i)).toFixed(8)}, ${(r*Math.sin(i)).toFixed(8)})`}).join(`,
    `)}
  );
  float lit(vec3 at, float spread) {
    if (any(lessThan(at, vec3(0.))) || any(greaterThan(at, vec3(1.)))) return 1.;
    float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    vec2 axis = vec2(cos(turn), sin(turn)) * spread;
    mat2 basis = mat2(axis, vec2(-axis.y, axis.x));
    float sum = 0.;
    for (int i = 0; i < TAPS; i++) {
      sum += textureLod(u_shadowMap, vec3(at.xy + basis * DISK[i], at.z), 0.);
    }
    return sum / float(TAPS);
  }
`,I=`#version 300 es
  layout(location = 0) in vec3 a_position;
  layout(location = 1) in vec2 a_surface;
  layout(location = 2) in vec3 a_normal;
  layout(location = 3) in vec3 a_color;
  layout(location = 4) in vec4 i_x;
  layout(location = 5) in vec4 i_y;
  layout(location = 6) in vec4 i_z;
  layout(location = 7) in vec4 i_tint;
  uniform mat4 u_viewProjection;
  uniform mat4 u_light;
  uniform vec3 u_min;
  uniform vec3 u_size;
  uniform vec4 u_across;
  uniform vec4 u_upward;
  uniform float u_lift;
  out vec3 v_world;
  out vec3 v_normal;
  out vec3 v_base;
  out vec3 v_shadow;
  out vec2 v_picture;
  out float v_open;
  out float v_glow;
  flat out int v_material;
  void main() {
    vec4 local = vec4(a_position * u_size + u_min, 1.);
    v_world = vec3(dot(i_x, local), dot(i_y, local), dot(i_z, local));
    v_normal = normalize(vec3(
      dot(cross(i_y.xyz, i_z.xyz), a_normal),
      dot(cross(i_z.xyz, i_x.xyz), a_normal),
      dot(cross(i_x.xyz, i_y.xyz), a_normal)
    ));
    v_base = pow(a_color, vec3(2.2)) * i_tint.rgb;
    v_glow = i_tint.a;
    v_open = a_surface.y / 252.;
    v_material = int(a_surface.x);
    v_picture = vec2(dot(u_across, local), dot(u_upward, local));
    v_shadow = (u_light * vec4(v_world + v_normal * u_lift, 1.)).xyz * .5 + .5;
    gl_Position = u_viewProjection * vec4(v_world, 1.);
  }
`,L=e=>`#version 300 es
  precision highp float;
  precision highp int;
  precision highp sampler2DShadow;
  #define TAPS ${e}
  in vec3 v_world;
  in vec3 v_normal;
  in vec3 v_base;
  in vec3 v_shadow;
  in vec2 v_picture;
  in float v_open;
  in float v_glow;
  flat in int v_material;
  uniform sampler2DShadow u_shadowMap;
  uniform highp sampler2D u_picture;
  uniform bool u_hasPicture;
  uniform vec4 u_pictureArea;
  uniform vec3 u_eye;
  uniform vec3 u_key;
  uniform vec3 u_keySide;
  uniform vec3 u_keyColor;
  uniform vec3 u_sky;
  uniform vec3 u_floor;
  uniform vec3 u_boxes;
  uniform vec3 u_lantern;
  uniform vec3 u_lanternColor;
  uniform float u_lanternReach;
  uniform float u_exposure;
  uniform float u_softness;
  out vec4 o_color;

  // roughness, metalness, clear coat, translucency
  const vec4 SURFACES[8] = vec4[8](
    vec4(.38, 0., 1., 0.), vec4(.26, .74, .3, 0.), vec4(.62, 0., .12, 0.), vec4(.58, 0., .1, .62),
    vec4(.5, 0., .2, .4), vec4(.04, 0., 1., 0.), vec4(.2, 0., 1., 0.), vec4(.62, 0., .3, 0.)
  );
  ${F(e)}
  vec3 below;

  float softbox(vec3 d, vec3 light, vec3 side, vec2 extent, float blur) {
    float facing = dot(d, light);
    vec2 p = vec2(dot(d, side), dot(d, cross(light, side))) / max(facing, .001);
    vec2 edge = (1. - smoothstep(extent - blur, extent + blur, abs(p)));
    return edge.x * edge.y * smoothstep(0., .25, facing);
  }

  vec3 studio(vec3 d, float rough, float key) {
    float blur = .02 + rough * rough * 1.7;
    float dim = 1. / (1. + rough * rough * 2.6);
    float horizon = .1 + rough;
    vec3 light = mix(below, u_sky, smoothstep(-horizon, horizon * 1.15, d.y));
    light *= 1. - .42 * (1. - rough) * exp(-22. * d.y * d.y);
    light += u_keyColor * u_boxes.x * dim * key * softbox(d, u_key, u_keySide, vec2(.52, .4), blur);
    light += vec3(1., .97, .94) * u_boxes.y * dim * softbox(d, vec3(-.916, .275, .293), vec3(0., .729, -.684), vec2(.85, .13), blur);
    light += vec3(.9, .97, 1.) * u_boxes.z * dim * softbox(d, vec3(.744, .33, -.581), vec3(0., .87, .493), vec2(.8, .2), blur);
    return light;
  }

  vec3 bounce(float open, vec3 albedo) {
    vec3 a = 2.0404 * albedo - .3324;
    vec3 b = -4.7951 * albedo + .6417;
    vec3 c = 2.7552 * albedo + .6903;
    return max(vec3(open), ((open * a + b) * open + c) * open);
  }

  vec3 develop(vec3 c) {
    c *= u_exposure;
    float low = min(c.r, min(c.g, c.b));
    c -= low < .08 ? low - 6.25 * low * low : .04;
    float peak = max(c.r, max(c.g, c.b));
    if (peak > .76) {
      float next = 1. - .0576 / (peak - .52);
      c = mix(c * next / peak, vec3(next), 1. - 1. / (.15 * (peak - next) + 1.));
    }
    return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  }

  void main() {
    vec4 surface = SURFACES[v_material];
    below = mix(u_floor, vec3(dot(u_floor, vec3(.34, .46, .2))), surface.y * .75);
    vec3 normal = normalize(v_normal);
    vec3 toEye = normalize(u_eye - v_world);
    float facing = clamp(dot(normal, toEye), 0., 1.);
    vec3 mirrored = reflect(-toEye, normal);
    float edge = pow(1. - facing, 5.);
    float key = lit(v_shadow, u_softness);
    vec2 picture = clamp(v_picture, 0., 1.);
    vec3 base = v_base;
    // The picture flag is uniform across the draw, so implicit texture
    // derivatives remain valid. The untextured draw uses the old blank value.
    vec4 ink = u_hasPicture ? texture(u_picture, u_pictureArea.xy + picture * u_pictureArea.zw) : vec4(0.);
    // Fade the scan lines before they alias. Keep derivatives in uniform flow.
    float scanWidth = u_hasPicture ? fwidth(picture.y) * 58. : 0.;
    if (v_material == 7) base = mix(base, pow(ink.rgb, vec3(2.2)), ink.a);

    // Glass and the television overwrite the entire shaded color. Evaluate
    // only the glossy term they actually use, with the same material/shadow.
    if (v_material == 5 || v_material == 6) {
      vec3 glossy = studio(mirrored, .06, key);
      vec3 color;
      float cover = 1.;
      if (v_material == 5) {
        color = glossy * (.05 + .95 * edge) + vec3(.05 * edge);
        cover = clamp(.05 + .5 * edge + max(color.r, max(color.g, color.b)) * .55, 0., 1.);
      } else {
        vec2 centered = picture * 2. - 1.;
        float contrast = 1. - smoothstep(.25, .5, scanWidth);
        vec3 glass = pow(ink.rgb, vec3(2.2)) * (.82 + contrast * .18 * cos(picture.y * 6.2831853 * 58.));
        glass *= (1. - smoothstep(.55, 1.5, length(centered * centered)));
        color = glass * (.012 + v_glow) + glossy * (.05 + .95 * edge) * .8;
      }
      o_color = vec4(develop(color) * cover, cover);
      return;
    }

    float sheen = clamp(pow(facing + v_open, exp2(-16. * surface.x - 1.)) - 1. + v_open, 0., 1.);
    float toKey = dot(normal, u_key);
    float wrap = surface.w * .45;
    vec3 around = studio(normal, 1., key);
    vec3 glossy = studio(mirrored, .06, key);

    vec3 received = around * bounce(v_open, base)
      + u_keyColor * max((toKey + wrap) / (1. + wrap), 0.) * mix(key, 1., wrap * .35) * mix(1., v_open, .35);
    vec3 toLantern = (u_lantern - v_world) / u_lanternReach;
    float near = 1. / (1. + 3. * dot(toLantern, toLantern));
    vec3 lantern = u_lanternColor * near * near * v_open;
    received += lantern * clamp(dot(normal, normalize(toLantern)) * .7 + .3, 0., 1.);
    vec3 color = base * (1. - surface.y) * received;
    color += lantern * (surface.y * base + .05) * pow(max(dot(mirrored, normalize(toLantern)), 0.), 24.) * 3.;
    color += base * sqrt(base) * u_keyColor * max(-toKey, 0.) * surface.w * v_open;
    color += (base * .5 + .08) * surface.w * pow(1. - facing, 3.) * around * v_open;

    vec3 tint = mix(vec3(.04), base, surface.y);
    vec3 fresnel = tint + (max(vec3(1. - surface.x), tint) - tint) * edge;
    color += studio(mirrored, surface.x, key) * fresnel * sheen;
    float coat = (.04 + .96 * edge) * surface.z;
    color = color * (1. - coat * .7) + glossy * coat * sheen;
    color += base * v_glow;
    o_color = vec4(develop(color), 1.);
  }
`,R=`#version 300 es
  layout(location = 0) in vec3 a_position;
  layout(location = 4) in vec4 i_x;
  layout(location = 5) in vec4 i_y;
  layout(location = 6) in vec4 i_z;
  uniform mat4 u_viewProjection;
  uniform vec3 u_min;
  uniform vec3 u_size;
  void main() {
    vec4 local = vec4(a_position * u_size + u_min, 1.);
    vec3 world = vec3(dot(i_x, local), dot(i_y, local), dot(i_z, local));
    gl_Position = u_viewProjection * vec4(world, 1.);
  }
`,z=`#version 300 es
  precision mediump float;
  void main() {}
`,B=`#version 300 es
  layout(location = 0) in vec2 a_corner;
  uniform mat4 u_viewProjection;
  uniform mat4 u_light;
  uniform vec4 u_plane;
  out vec2 v_corner;
  out vec2 v_place;
  out vec3 v_shadow;
  void main() {
    vec4 world = vec4(u_plane.x + a_corner.x * u_plane.w, u_plane.y, u_plane.z + a_corner.y * u_plane.w, 1.);
    v_corner = a_corner;
    v_place = world.xz;
    v_shadow = (u_light * world).xyz * .5 + .5;
    gl_Position = u_viewProjection * world;
  }
`,V=e=>`#version 300 es
  precision highp float;
  precision highp sampler2DShadow;
  #define TAPS ${e}
  in vec2 v_corner;
  in vec2 v_place;
  in vec3 v_shadow;
  uniform sampler2DShadow u_shadowMap;
  uniform vec4 u_shade;
  uniform vec4 u_foot;
  uniform float u_softness;
  uniform float u_depth;
  out vec4 o_color;
  ${F(e)}
  void main() {
    float dark = 1. - lit(v_shadow, u_softness * 1.6);
    if (u_foot.z > 0.) {
      vec2 d = max(abs(v_place) - u_foot.xy, 0.);
      dark = 1. - (1. - dark) * (1. - u_foot.w * exp(-dot(d, d) / (u_foot.z * u_foot.z)));
    }
    float cover = dark * u_shade.a * (1. - smoothstep(.4, 1., length(v_corner))) * (1. - smoothstep(u_depth * .6, u_depth, abs(v_place.y)));
    o_color = vec4(pow(u_shade.rgb, vec3(1. / 2.2)) * cover, cover);
  }
`,H=`#version 300 es
  layout(location = 0) in vec2 a_corner;
  void main() { gl_Position = vec4(a_corner, 0., 1.); }
`,U=`#version 300 es
  precision highp float;
  uniform highp sampler2D u_frame;
  uniform ivec2 u_last;
  out vec4 o_color;
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec4 m = texelFetch(u_frame, p, 0);
    vec4 l = texelFetch(u_frame, max(p - ivec2(1, 0), ivec2(0)), 0);
    vec4 r = texelFetch(u_frame, min(p + ivec2(1, 0), u_last), 0);
    vec4 t = texelFetch(u_frame, min(p + ivec2(0, 1), u_last), 0);
    vec4 b = texelFetch(u_frame, max(p - ivec2(0, 1), ivec2(0)), 0);
    vec4 contrast = abs(l - r) + abs(t - b);
    float edge = max(contrast.a, dot(contrast.rgb, vec3(.299, .587, .114)));
    o_color = mix(m, (l + r + t + b) * .25, .42 * smoothstep(.09, .6, edge));
  }
`;function W(e,t){return e===t?t:Math.max(0,e-1)}var G=16,K=4e3,q=r(1,1,1),J=r(),Y=class{gl;handle;places=new Map;constructor(e,t,n){this.gl=e,this.handle=e.createProgram();for(let[r,i]of[[e.VERTEX_SHADER,t],[e.FRAGMENT_SHADER,n]]){let t=e.createShader(r);if(!t)throw Error(`WebGL context lost`);e.shaderSource(t,i),e.compileShader(t),e.attachShader(this.handle,t)}e.linkProgram(this.handle)}get ready(){let{gl:e,handle:t}=this;if(e.getProgramParameter(t,e.LINK_STATUS))return!0;let n=(e.getAttachedShaders(t)??[]).map(t=>e.getShaderInfoLog(t));throw Error([e.getProgramInfoLog(t),...n].filter(Boolean).join(`
`))}at(e){let t=this.places.get(e);return t===void 0&&this.places.set(e,t=this.gl.getUniformLocation(this.handle,e)),t}vector(e,{x:t,y:n,z:r}){this.gl.uniform3f(this.at(e),t,n,r)}},X=class{data=new Float32Array(1024);batches=[];casters=[];fill(e,t,n){let r=e.reduce((e,t)=>e+t.instances.length,0)*2*G;this.data.length<r&&(this.data=new Float32Array(r*2));let{casters:i,batches:a}=this,s=0;for(let r=0;r<e.length;r++){let{mesh:c,glass:l,casts:u,instances:d}=e[r],f=a[r]??={first:0,count:0,shadowFirst:0,shadowCount:0};f.first=s;let p=!0;for(let e of d){let r=!o(t,e.at,c.min,c.size),a=!l&&u!==!1&&!o(n,e.at,c.min,c.size);r&&this.write(s++,e),a&&i.push(e),r!==a&&(p=!1)}if(f.count=s-f.first,f.shadowCount=i.length,f.shadowFirst=p?f.first:s,!p)for(let e of i)this.write(s++,e);i.length=0}return s*G}write(e,{at:t,tint:n=q,glow:r=0}){let i=e*G,a=this.data;a[i]=t.xx,a[i+1]=t.xy,a[i+2]=t.xz,a[i+3]=t.x,a[i+4]=t.yx,a[i+5]=t.yy,a[i+6]=t.yz,a[i+7]=t.y,a[i+8]=t.zx,a[i+9]=t.zy,a[i+10]=t.zz,a[i+11]=t.z,a[i+12]=n.x,a[i+13]=n.y,a[i+14]=n.z,a[i+15]=r}};function Z(e){let t=e.getParameter(e.RENDERER);if(t===`WebKit WebGL`){let n=e.getExtension(`WEBGL_debug_renderer_info`);n&&(t=e.getParameter(n.UNMASKED_RENDERER_WEBGL))}return t}var Q=class{canvas;sources=new WeakMap;lightweight;gl;solid;depth;ground;packs=new Map;faces;motionMesh=!1;instances;corners;shadowTarget;shadowSize;blank;stream=new X;multisampled;resolve;singleSample;constructor(e){this.canvas=e.canvas??document.createElement(`canvas`);let t=this.canvas.getContext(`webgl2`,{alpha:!0,antialias:!0,preserveDrawingBuffer:!!e.canvas,premultipliedAlpha:!0,powerPreference:`high-performance`,failIfMajorPerformanceCaveat:!0}),n=t??this.canvas.getContext(`webgl2`,{alpha:!0,antialias:!1,preserveDrawingBuffer:!!e.canvas});if(!n)throw Error(`WebGL 2 unavailable`);let r=Z(n);this.lightweight=!t||/swiftshader|llvmpipe|softpipe|software|basic render/i.test(r),/swiftshader/i.test(r)&&(this.faces=new P(n)),this.gl=n,this.multisampled=!!n.getContextAttributes()?.antialias,this.canvas.addEventListener(`webglcontextlost`,e.onLost,{once:!0});let i=this.lightweight?4:e.detailed?14:8;this.solid=new Y(n,I,L(i)),this.depth=new Y(n,R,z),this.ground=new Y(n,B,V(i)),this.lightweight&&(this.resolve=new Y(n,H,U),this.singleSample={target:n.createFramebuffer(),color:n.createTexture(),depth:n.createRenderbuffer(),width:0,height:0}),this.instances=n.createBuffer(),this.corners=n.createVertexArray(),n.bindVertexArray(this.corners),n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),n.STATIC_DRAW),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0),n.bindVertexArray(null),this.shadowSize=this.lightweight?512:e.detailed?2048:1024;let a=n.createTexture();n.activeTexture(n.TEXTURE0),n.bindTexture(n.TEXTURE_2D,a),n.texStorage2D(n.TEXTURE_2D,1,n.DEPTH_COMPONENT24,this.shadowSize,this.shadowSize);for(let[e,t]of[[n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE],[n.TEXTURE_COMPARE_FUNC,n.LEQUAL],[n.TEXTURE_MIN_FILTER,n.NEAREST],[n.TEXTURE_MAG_FILTER,n.NEAREST],[n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE],[n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE]])n.texParameteri(n.TEXTURE_2D,e,t);this.shadowTarget=n.createFramebuffer(),n.bindFramebuffer(n.FRAMEBUFFER,this.shadowTarget),n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,a,0),n.drawBuffers([n.NONE]),n.bindFramebuffer(n.FRAMEBUFFER,null),this.blank=n.createTexture(),n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,this.blank),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,new Uint8Array(4))}get lost(){return this.gl.isContextLost()}async compile(){let{gl:e}=this,t=e.getExtension(`KHR_parallel_shader_compile`),n=[this.solid,this.depth,this.ground];this.resolve&&n.push(this.resolve);let r=performance.now()+K;for(;t&&performance.now()<r&&!n.every(({handle:n})=>e.getProgramParameter(n,t.COMPLETION_STATUS_KHR));)await new Promise(e=>setTimeout(e,16));if(!n.every(e=>e.ready))throw Error(`Shaders did not link`)}upload(e){let t=this.packs.get(e);if(t)return t;let{gl:n}=this,r=n.createVertexArray();n.bindVertexArray(r),n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,e.vertices,n.STATIC_DRAW),n.vertexAttribPointer(0,3,n.UNSIGNED_SHORT,!1,16,0),n.vertexAttribPointer(1,2,n.UNSIGNED_BYTE,!1,16,6),n.vertexAttribPointer(2,3,n.BYTE,!0,16,8),n.vertexAttribPointer(3,3,n.UNSIGNED_BYTE,!0,16,12);let i=n.createBuffer();n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,i),n.bufferData(n.ELEMENT_ARRAY_BUFFER,e.indices,n.STATIC_DRAW);for(let e=0;e<8;e++)n.enableVertexAttribArray(e);for(let e=4;e<8;e++)n.vertexAttribDivisor(e,1);n.bindBuffer(n.ARRAY_BUFFER,this.instances);let a={array:r,indices:i};return this.packs.set(e,a),a}picture(e,t){let{gl:n}=this,r=t??n.createTexture();if(this.lightweight&&typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement&&this.sources.set(r,e),n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,r),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!0),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,n.RGBA,n.UNSIGNED_BYTE,e),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!1),n.generateMipmap(n.TEXTURE_2D),!t){let e=n.getExtension(`EXT_texture_filter_anisotropic`);e&&n.texParameteri(n.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR_MIPMAP_LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE)}return r}deletePicture(e){e&&(this.sources.delete(e),this.gl.deleteTexture(e))}bindTarget(){let{gl:e,singleSample:t,canvas:n}=this;if(e.bindFramebuffer(e.FRAMEBUFFER,t?.target??null),!t||n.width===t.width&&n.height===t.height)return;let{width:r,height:i}=n;e.activeTexture(e.TEXTURE2),e.bindTexture(e.TEXTURE_2D,t.color),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,r,i,0,e.RGBA,e.UNSIGNED_BYTE,null),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t.color,0),e.bindRenderbuffer(e.RENDERBUFFER,t.depth),e.renderbufferStorage(e.RENDERBUFFER,e.DEPTH_COMPONENT24,r,i),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.RENDERBUFFER,t.depth),t.width=r,t.height=i}render(e,t,n,a,o=!1,p=!1){let{gl:m}=this;if(this.lost)return;let h=Math.max(n,this.canvas.width),g=Math.max(a,this.canvas.height);(this.lightweight&&!o||h*g>5e6)&&(this.canvas.width>n&&(this.canvas.width=n),this.canvas.height>a&&(this.canvas.height=a)),this.canvas.width<n&&(this.canvas.width=n),this.canvas.height<a&&(this.canvas.height=a),this.motionMesh=this.lightweight&&!o;let{focus:_,light:v,camera:y}=e,b=u(v.key),x=_.radius*2,S=d(c(_.radius,1,x*2),s(l(_.center,i(b,x)),_.center,Math.abs(b.y)>.98?r(0,0,1):r(0,1,0))),C=f(y,n/a),w=v.softness/(_.radius*2),{stream:T}=this;o?this.faces?.suspend():this.faces?.update(C,S,n,a,this.shadowSize);let E=T.fill(t,C,S);if(E&&(m.bindBuffer(m.ARRAY_BUFFER,this.instances),m.bufferData(m.ARRAY_BUFFER,T.data,m.STREAM_DRAW,0,E)),m.enable(m.DEPTH_TEST),m.enable(m.CULL_FACE),m.disable(m.BLEND),m.depthMask(!0),m.bindFramebuffer(m.FRAMEBUFFER,this.shadowTarget),m.viewport(0,0,this.shadowSize,this.shadowSize),m.clear(m.DEPTH_BUFFER_BIT),m.enable(m.POLYGON_OFFSET_FILL),m.polygonOffset(1.6,3),m.useProgram(this.depth.handle),m.uniformMatrix4fv(this.depth.at(`u_viewProjection`),!1,S),t.forEach((e,t)=>{let{shadowFirst:n,shadowCount:r}=T.batches[t];r&&this.instanced(this.depth,e,n,r)}),m.disable(m.POLYGON_OFFSET_FILL),p)return this.refine(a,(r,i)=>this.color(e,t,n,a,o,C,S,b,w,r,i));this.color(e,t,n,a,o,C,S,b,w,0,a)}async refine(e,t){let{gl:n}=this,r=Math.ceil(e/16);for(let i=0;i<e;i+=r){let a=n.fenceSync(n.SYNC_GPU_COMMANDS_COMPLETE,0);if(!a)throw Error(`Still fence unavailable`);n.flush();try{for(;;){let e=n.clientWaitSync(a,0,0);if(e===n.WAIT_FAILED||this.lost)throw Error(`Lost still context`);if(e!==n.TIMEOUT_EXPIRED)break;await new Promise(e=>setTimeout(e,4))}}finally{n.deleteSync(a)}t(i,Math.min(r,e-i))}n.disable(n.SCISSOR_TEST)}color(e,t,n,i,s,c,l,d,f,p,m){let{gl:h,solid:g,stream:_}=this,{focus:v,light:y,camera:b}=e,x=m===i?void 0:c.slice();if(x){let e=i/(m+4),t=(i-2*p-m)/(m+4);for(let n=1;n<16;n+=4)x[n]=e*c[n]+t*c[n+2];h.disable(h.BLEND),h.enable(h.DEPTH_TEST)}let S=s&&this.multisampled?void 0:this.resolve;if(S?this.bindTarget():h.bindFramebuffer(h.FRAMEBUFFER,null),h.viewport(0,0,n,i),h.scissor(0,p,n,m),h.enable(h.SCISSOR_TEST),h.clearColor(0,0,0,0),h.clear(h.COLOR_BUFFER_BIT|h.DEPTH_BUFFER_BIT),m===i&&h.disable(h.SCISSOR_TEST),h.useProgram(g.handle),h.activeTexture(h.TEXTURE1),h.uniform1i(g.at(`u_shadowMap`),0),h.uniform1i(g.at(`u_picture`),1),h.uniformMatrix4fv(g.at(`u_viewProjection`),!1,c),h.uniformMatrix4fv(g.at(`u_light`),!1,l),h.uniform1f(g.at(`u_lift`),v.radius*2.4/this.shadowSize),h.uniform1f(g.at(`u_softness`),f),h.uniform1f(g.at(`u_exposure`),y.exposure),g.vector(`u_eye`,b.eye),g.vector(`u_key`,d),g.vector(`u_keySide`,u(a(r(0,1,0),d))),g.vector(`u_keyColor`,y.keyColor),g.vector(`u_sky`,y.sky),g.vector(`u_floor`,y.floor),g.vector(`u_boxes`,y.boxes),g.vector(`u_lantern`,y.lantern?.at??J),g.vector(`u_lanternColor`,y.lantern?.color??J),h.uniform1f(g.at(`u_lanternReach`),y.lantern?.reach??1),t.forEach((e,t)=>{let{first:n,count:r}=_.batches[t];!e.glass&&r&&(x&&e.instances.every(t=>o(x,t.at,e.mesh.min,e.mesh.size))||this.instanced(g,e,n,r))}),h.enable(h.BLEND),h.blendFunc(h.ONE,h.ONE_MINUS_SRC_ALPHA),h.depthMask(!1),e.ground&&this.floor(e.ground,c,l,f),t.some(({glass:e})=>e)&&(h.useProgram(g.handle),t.forEach((e,t)=>{let{first:n,count:r}=_.batches[t];e.glass&&r&&(x&&e.instances.every(t=>o(x,t.at,e.mesh.min,e.mesh.size))||this.instanced(g,e,n,r))})),h.depthMask(!0),S){if(x){let e=W(p,i);h.scissor(0,e,n,W(p+m,i)-e)}h.bindFramebuffer(h.FRAMEBUFFER,null),h.disable(h.BLEND),h.disable(h.DEPTH_TEST),h.useProgram(S.handle),h.uniform1i(S.at(`u_frame`),2),h.uniform2i(S.at(`u_last`),n-1,i-1),h.bindVertexArray(this.corners),h.drawArrays(h.TRIANGLE_STRIP,0,4)}}present(e,t,n){e.clearRect(0,0,t,n),e.drawImage(this.canvas,0,this.canvas.height-n,t,n,0,0,t,n)}instanced(e,t,n,r){let i=n*G*4,{gl:a}=this,{pack:o,picture:s}=t,c=this.motionMesh&&t.mesh.motion?t.mesh.motion:t.mesh,{array:l,indices:u}=this.upload(o);a.bindVertexArray(l);for(let e=0;e<4;e++)a.vertexAttribPointer(4+e,4,a.FLOAT,!1,64,i+e*16);if(e.vector(`u_min`,c.min),a.uniform3f(e.at(`u_size`),c.size.x/v,c.size.y/v,c.size.z/v),e===this.solid&&(a.bindTexture(a.TEXTURE_2D,s?.texture??this.blank),a.uniform1i(e.at(`u_hasPicture`),+!!s),s&&(a.uniform4f(e.at(`u_across`),...s.across),a.uniform4f(e.at(`u_upward`),...s.upward),a.uniform4f(e.at(`u_pictureArea`),...s.area??[0,0,1,1]))),r===1&&this.faces?.draw(t,this.stream.data,n*G,e===this.depth,u,c))return;let d=o.indices.BYTES_PER_ELEMENT;a.drawElementsInstanced(a.TRIANGLES,c.count,d===2?a.UNSIGNED_SHORT:a.UNSIGNED_INT,c.first*d,r)}floor(e,t,n,r){let{gl:i}=this,a=this.ground;i.useProgram(a.handle),i.disable(i.CULL_FACE),i.uniform1i(a.at(`u_shadowMap`),0),i.uniformMatrix4fv(a.at(`u_viewProjection`),!1,t),i.uniformMatrix4fv(a.at(`u_light`),!1,n),i.uniform4f(a.at(`u_plane`),e.center.x,e.y,e.center.z,e.radius),i.uniform4f(a.at(`u_shade`),e.color.x,e.color.y,e.color.z,e.strength),i.uniform4f(a.at(`u_foot`),...e.foot??[0,0,0,0]),i.uniform1f(a.at(`u_softness`),r),i.uniform1f(a.at(`u_depth`),e.depth??1e6),i.bindVertexArray(this.corners),i.drawArrays(i.TRIANGLE_STRIP,0,4),i.enable(i.CULL_FACE)}},ee={gifts:`/remakelive-studio/landing/landing-assets/gifts-CHhuN5ZC.bin`,machine:`/remakelive-studio/landing/landing-assets/machine-Dmh7hApj.bin`,shelf:`/remakelive-studio/landing/landing-assets/shelf-C0Aqt0F9.bin`},te=6,$=.05,ne=class{renderer;packs=new Map;slots=new Map;frame=0;last=0;stalled=0;views=new IntersectionObserver(e=>{for(let{target:t,isIntersecting:n}of e){let e=this.slots.get(t);e&&e.visible!==n&&(e.visible=n,this.trySlot(e,()=>{n?(this.fit(e),e.scene.enter?.()):(this.cancelStill(e),e.scene.leave?.(),e.canvas.width=e.canvas.height=1)}))}this.wake()},{rootMargin:`12% 0%`});sizes=new ResizeObserver(e=>{for(let{target:t}of e){let e=this.slots.get(t);e?.visible&&this.trySlot(e,()=>this.fit(e))}this.wake()});constructor(r){this.renderer=new Q({detailed:matchMedia(`(min-width: 760px)`).matches,onLost:r}),t([n,e],()=>this.repaint());let i=()=>{matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(`change`,()=>{for(let e of this.slots.values())e.visible&&this.trySlot(e,()=>this.fit(e));this.wake(),i()},{once:!0})};i(),document.addEventListener(`visibilitychange`,()=>{if(document.hidden){for(let e of this.slots.values())this.cancelStill(e);cancelAnimationFrame(this.frame),this.frame=0}else this.repaint()})}pack(e){let t=this.packs.get(e);return t||this.packs.set(e,t=T(ee[e])),t}mount(e,t,n){let r=e.getContext(`2d`);if(!r)throw Error(`2D canvas is not available`);let i={canvas:e,context:r,scene:t,size:{width:0,height:0},budget:new _,contacts:[],visible:!1,dirty:!0,blank:0,onFailure:n};this.slots.set(e,i);try{this.fit(i)}catch(e){throw this.unmount(i),e}this.sizes.observe(e),this.views.observe(e);let a=this;return{get predicting(){return a.stalled===0},contact:e=>{this.stalled?i.contacts.push(e):e()},wake:()=>{this.slots.get(e)===i&&(this.cancelStill(i),i.dirty=!0,i.visible&&this.wake())},dispose:()=>this.unmount(i)}}unmount(e){this.slots.get(e.canvas)===e&&(this.cancelStill(e),this.slots.delete(e.canvas),this.sizes.unobserve(e.canvas),this.views.unobserve(e.canvas))}trySlot(e,t){try{t()}catch{this.unmount(e),e.onFailure()}}repaint(){for(let e of this.slots.values())this.cancelStill(e),e.dirty=!0;this.wake()}fit(e,t=e.canvas.clientWidth,n=e.canvas.clientHeight){this.cancelStill(e),e.refined=!1;let{canvas:r,size:i}=e,a=g(t,n,devicePixelRatio,this.renderer.lightweight,e.quality),o=Math.max(1,Math.round(t*a)),s=Math.max(1,Math.round(n*a));r.width!==o&&(r.width=o),r.height!==s&&(r.height=s),e.dirty=!0,(t!==i.width||n!==i.height)&&(e.size={width:t,height:n},e.scene.resize?.(e.size))}wake(){this.frame||document.hidden||(this.last=performance.now(),this.frame=requestAnimationFrame(this.tick))}tick=e=>{this.frame=0;let t=Math.max(0,(e-this.last)/1e3);this.last=e,this.stalled=t>$?3:Math.max(0,this.stalled-1);let r=!1;for(let e of this.slots.values())e.visible&&e.size.width&&this.trySlot(e,()=>{let i=e.scene.update(Math.min(t,$),n.value),a=i===`move`?e.budget.sample(t):void 0;a!==e.quality&&(e.quality=a,this.fit(e,e.size.width,e.size.height)),i===`move`&&(e.dirty=!0),e.dirty&&i!==`work`&&(e.refined&&this.fit(e,e.size.width,e.size.height),this.paint(e,i===`rest`));for(let t of e.contacts)t();e.contacts.length=0,r||=i!==`rest`||e.dirty});r&&!document.hidden&&(this.frame||=requestAnimationFrame(this.tick))};cancelStill(e){e.still?.cancel(),e.still=void 0}paint(e,t){let{canvas:n,context:r,scene:i,size:a}=e,{width:o,height:s}=n,{shot:c,draws:l}=i.shoot(a);if(this.renderer.render(c,l,o,s,e.quality===void 0),this.renderer.present(r,o,s),e.dirty=!1,e.blank!==void 0&&i.solid?.()){if(this.painted(n))e.blank=void 0;else if(++e.blank>=te)throw Error(`The browser draws an empty scene`);else e.dirty=!0}if(!t||!this.renderer.lightweight||e.blank!==void 0||!e.visible||typeof OffscreenCanvas>`u`||typeof Worker>`u`||typeof createImageBitmap>`u`)return;let u=p(a.width,a.height,devicePixelRatio);if(u.width<=o||u.height<=s)return;this.cancelStill(e);let d=new m(this.renderer,{shot:c,draws:l},u.width,u.height,t=>{e.still!==d||this.slots.get(n)!==e||document.hidden||!e.visible||e.dirty||e.quality!==void 0||this.renderer.lost||(n.width=t.width,n.height=t.height,e.refined=!0,r.drawImage(t,0,0))});e.still=d}painted(e){let t=document.createElement(`canvas`);t.width=t.height=48;let n=t.getContext(`2d`,{willReadFrequently:!0});n.drawImage(e,0,0,48,48);let{data:r}=n.getImageData(0,0,48,48);for(let e=3;e<r.length;e+=4)if(r[e]>8)return!0;return!1}},re;function ie(e){return re??=(async()=>{if(navigator.connection?.saveData||!(`DecompressionStream`in window))return null;try{let t=new ne(e);return t.renderer.lightweight?await t.renderer.compile():await Promise.all([t.renderer.compile(),t.pack(`gifts`)]),t}catch{return null}})()}export{ie as openStudio};