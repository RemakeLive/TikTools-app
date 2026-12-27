(function(){let e=(e=0,t=0,n=0)=>({x:e,y:t,z:n}),t=(t,n)=>e(t.x+n.x,t.y+n.y,t.z+n.z),n=(t,n)=>e(t.x-n.x,t.y-n.y,t.z-n.z),r=(t,n)=>e(t.x*n,t.y*n,t.z*n),i=(e,t)=>e.x*t.x+e.y*t.y+e.z*t.z,a=(t,n)=>e(t.y*n.z-t.z*n.y,t.z*n.x-t.x*n.z,t.x*n.y-t.y*n.x),o=e=>r(e,1/(Math.hypot(e.x,e.y,e.z)||1)),s={x:0,y:0,z:0,w:1};function c(t,n=s,r=1){let i=typeof r==`number`?e(r,r,r):r,{x:a,y:o,z:c,w:l}=n;return{xx:(1-2*(o*o+c*c))*i.x,xy:2*(a*o-c*l)*i.y,xz:2*(a*c+o*l)*i.z,x:t.x,yx:2*(a*o+c*l)*i.x,yy:(1-2*(a*a+c*c))*i.y,yz:2*(o*c-a*l)*i.z,y:t.y,zx:2*(a*c-o*l)*i.x,zy:2*(o*c+a*l)*i.y,zz:(1-2*(a*a+o*o))*i.z,z:t.z}}c(e());function l(t,r,s=e(0,1,0)){let c=o(n(t,r)),l=o(a(s,c)),u=a(c,l);return new Float32Array([l.x,u.x,c.x,0,l.y,u.y,c.y,0,l.z,u.z,c.z,0,-i(l,t),-i(u,t),-i(c,t),1])}function u(e,t,n,r,i={x:0,y:0}){let a=1/Math.tan(e/2);return new Float32Array([a/t,0,0,0,0,a,0,0,-i.x*2,-i.y*2,(r+n)/(n-r),-1,0,0,2*r*n/(n-r),0])}let d=(e,t)=>p(u(e.fov,t,e.near,e.far,e.shift),l(e.eye,e.target));function f(e,t,n){return new Float32Array([1/e,0,0,0,0,1/e,0,0,0,0,2/(t-n),0,0,0,(n+t)/(t-n),1])}function p(e,t){let n=/* @__PURE__ */ new Float32Array(16);for(let r=0;r<4;r++)for(let i=0;i<4;i++){let a=0;for(let n=0;n<4;n++)a+=e[n*4+i]*t[r*4+n];n[r*4+i]=a}return n}function m(e,t,n,r){let i=r.x/2,a=r.y/2,o=r.z/2,s=n.x+i,c=n.y+a,l=n.z+o,u=t.xx*s+t.xy*c+t.xz*l+t.x,d=t.yx*s+t.yy*c+t.yz*l+t.y,f=t.zx*s+t.zy*c+t.zz*l+t.z;for(let n=0;n<3;n++)for(let r=-1;r<=1;r+=2){let s=e[3]+r*e[n],c=e[7]+r*e[n+4],l=e[11]+r*e[n+8],p=e[15]+r*e[n+12],m=Math.abs(s*t.xx+c*t.yx+l*t.zx)*i+Math.abs(s*t.xy+c*t.yy+l*t.zy)*a+Math.abs(s*t.xz+c*t.yz+l*t.zz)*o;if(s*u+c*d+l*f+p<-m*1.001-.001)return!0}return!1}let h=16383,g=16/Uint16Array.BYTES_PER_ELEMENT;var _=class{key=/* @__PURE__ */ new Float32Array(28);width=0;height=0;count=-1;buffer;changed(e,t,n,r,i){let{key:a}=this,o=r!==this.width||i!==this.height;for(let t=0;t<16;t++)o||=a[t]!==e[t],a[t]=e[t];for(let e=0;e<12;e++)o||=a[e+16]!==t[n+e],a[e+16]=t[n+e];return this.width=r,this.height=i,o}},v=class{pack;vertices;ranges=/* @__PURE__ */ new WeakMap;xy;flags;indices=/* @__PURE__ */ new Uint16Array;constructor(e){this.pack=e,this.vertices=new Uint16Array(e.vertices);let t=e.vertices.byteLength/16;this.xy=new Float64Array(t*2),this.flags=new Uint8Array(t)}range(e){let t=this.ranges.get(e);if(!t){let n=1/0,r=-1;for(let t=e.first;t<e.first+e.count;t++){let e=this.pack.indices[t];n=Math.min(n,e),r=Math.max(r,e)}t={first:n,end:r+1,camera:new _,light:new _},this.ranges.set(e,t),e.count>this.indices.length&&(this.indices=new Uint16Array(e.count))}return t}};function y(e,{min:t,size:n},r,i,a){let o=Math.fround(t.x),s=Math.fround(t.y),c=Math.fround(t.z),l=Math.fround(n.x/h),u=Math.fround(n.y/h),d=Math.fround(n.z/h),f=Math.abs(o)+Math.abs(l)*h,p=Math.abs(s)+Math.abs(u)*h,m=Math.abs(c)+Math.abs(d)*h,g=e=>Math.abs(i[e])*f+Math.abs(i[e+1])*p+Math.abs(i[e+2])*m+Math.abs(i[e+3]),_=g(a),v=g(a+4),y=g(a+8),b=1;for(let t=0;t<4;t++){let n=r[t],f=r[t+4],p=r[t+8],m=r[t+12],h=n*i[a]+f*i[a+4]+p*i[a+8],g=n*i[a+1]+f*i[a+5]+p*i[a+9],x=n*i[a+2]+f*i[a+6]+p*i[a+10];e[t]=h*l,e[t+4]=g*u,e[t+8]=x*d,e[t+12]=h*o+g*s+x*c+n*i[a+3]+f*i[a+7]+p*i[a+11]+m,b=Math.max(b,Math.abs(n)*_+Math.abs(f)*v+Math.abs(p)*y+Math.abs(m))}return b*2e-6}function b({vertices:e,xy:t,flags:n},{first:r,end:i},a,o,s,c){let l=1/0,u=2*c;for(let c=r,d=r*g;c<i;c++,d+=g){let r=e[d],i=e[d+1],f=e[d+2],p=r*a[3]+i*a[7]+f*a[11]+a[15],m=r*a[0]+i*a[4]+f*a[8]+a[12],h=r*a[1]+i*a[5]+f*a[9]+a[13],g=r*a[2]+i*a[6]+f*a[10]+a[14];if(Math.max(Math.abs(m),Math.abs(h),Math.abs(g))>=p-u){let e=p+u;n[c]=64|Number(m<-e)|Number(m>e)<<1|Number(h<-e)<<2|Number(h>e)<<3|Number(g<-e)<<4|Number(g>e)<<5;continue}n[c]=0,l=Math.min(l,p);let _=.5/p;t[c*2]=m*_*o,t[c*2+1]=h*_*s}return Math.max(o,s)*c/(l-c)}function x({xy:e,flags:t,pack:n,indices:r},i,a){let o=n.indices,s=2*a,c=2*s*s,l=0;for(let n=i.first;n<i.first+i.count;n+=3){let i=o[n],a=o[n+1],u=o[n+2],d=t[i],f=t[a],p=t[u];if(d|f|p){if(d&f&p&63)continue}else{let t=e[2*i],n=e[2*i+1],r=e[2*a]-t,o=e[2*a+1]-n,l=e[2*u]-t,d=e[2*u+1]-n,f=s*(Math.abs(r)+Math.abs(o)+Math.abs(l)+Math.abs(d))+c;if(r*d-o*l<-f)continue}r[l++]=i,r[l++]=a,r[l++]=u}return l}var S=class{gl;packs=/* @__PURE__ */ new WeakMap;transform=/* @__PURE__ */ new Float64Array(16);subpixel;camera;light;width=0;height=0;shadowSize=0;constructor(e){this.gl=e,this.subpixel=2**-(e.getParameter(e.SUBPIXEL_BITS)||4)}suspend(){this.camera=this.light=void 0}update(e,t,n,r,i){this.camera=e,this.light=t,this.width=n,this.height=r,this.shadowSize=i}draw({pack:e,mesh:t,glass:n},r,i,a,o,s=t){let c=a?this.light:this.camera;if(!c||n||s.count<12288||e.vertices.byteLength>0xffff0)return!1;let{gl:l}=this,u=this.packs.get(e);u||(u=new v(e),this.packs.set(e,u));let d=u.range(s),f=a?d.light:d.camera,p=a?this.shadowSize:this.width,m=a?this.shadowSize:this.height,h=f.changed(c,r,i,p,m);if(h){let e=y(this.transform,s,c,r,i),t=b(u,d,this.transform,p,m,e);f.count=x(u,s,t+this.subpixel)}if(f.count<0||f.count===s.count)return!1;if(!f.count)return!0;f.buffer??=l.createBuffer(),l.bindBuffer(l.ELEMENT_ARRAY_BUFFER,f.buffer);try{h&&l.bufferData(l.ELEMENT_ARRAY_BUFFER,u.indices,l.STREAM_DRAW,0,f.count),l.drawElementsInstanced(l.TRIANGLES,f.count,l.UNSIGNED_SHORT,0,1)}finally{l.bindBuffer(l.ELEMENT_ARRAY_BUFFER,o)}return!0}};let C=e=>`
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
`,w=e=>`#version 300 es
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
  ${C(e)}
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
`,T=e=>`#version 300 es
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
  ${C(e)}
  void main() {
    float dark = 1. - lit(v_shadow, u_softness * 1.6);
    if (u_foot.z > 0.) {
      vec2 d = max(abs(v_place) - u_foot.xy, 0.);
      dark = 1. - (1. - dark) * (1. - u_foot.w * exp(-dot(d, d) / (u_foot.z * u_foot.z)));
    }
    float cover = dark * u_shade.a * (1. - smoothstep(.4, 1., length(v_corner))) * (1. - smoothstep(u_depth * .6, u_depth, abs(v_place.y)));
    o_color = vec4(pow(u_shade.rgb, vec3(1. / 2.2)) * cover, cover);
  }
`;function E(e,t){return e===t?t:Math.max(0,e-1)}let D=e(1,1,1),O=e();var k=class{gl;handle;places=/* @__PURE__ */ new Map;constructor(e,t,n){this.gl=e,this.handle=e.createProgram();for(let[r,i]of[[e.VERTEX_SHADER,t],[e.FRAGMENT_SHADER,n]]){let t=e.createShader(r);if(!t)throw Error(`WebGL context lost`);e.shaderSource(t,i),e.compileShader(t),e.attachShader(this.handle,t)}e.linkProgram(this.handle)}get ready(){let{gl:e,handle:t}=this;if(e.getProgramParameter(t,e.LINK_STATUS))return!0;let n=(e.getAttachedShaders(t)??[]).map(t=>e.getShaderInfoLog(t));throw Error([e.getProgramInfoLog(t),...n].filter(Boolean).join(`
`))}at(e){let t=this.places.get(e);return t===void 0&&this.places.set(e,t=this.gl.getUniformLocation(this.handle,e)),t}vector(e,{x:t,y:n,z:r}){this.gl.uniform3f(this.at(e),t,n,r)}},A=class{data=/* @__PURE__ */ new Float32Array(1024);batches=[];casters=[];fill(e,t,n){let r=e.reduce((e,t)=>e+t.instances.length,0)*2*16;this.data.length<r&&(this.data=new Float32Array(r*2));let{casters:i,batches:a}=this,o=0;for(let r=0;r<e.length;r++){let{mesh:s,glass:c,casts:l,instances:u}=e[r],d=a[r]??={first:0,count:0,shadowFirst:0,shadowCount:0};d.first=o;let f=!0;for(let e of u){let r=!m(t,e.at,s.min,s.size),a=!c&&l!==!1&&!m(n,e.at,s.min,s.size);r&&this.write(o++,e),a&&i.push(e),r!==a&&(f=!1)}if(d.count=o-d.first,d.shadowCount=i.length,d.shadowFirst=f?d.first:o,!f)for(let e of i)this.write(o++,e);i.length=0}return o*16}write(e,{at:t,tint:n=D,glow:r=0}){let i=e*16,a=this.data;a[i]=t.xx,a[i+1]=t.xy,a[i+2]=t.xz,a[i+3]=t.x,a[i+4]=t.yx,a[i+5]=t.yy,a[i+6]=t.yz,a[i+7]=t.y,a[i+8]=t.zx,a[i+9]=t.zy,a[i+10]=t.zz,a[i+11]=t.z,a[i+12]=n.x,a[i+13]=n.y,a[i+14]=n.z,a[i+15]=r}};function j(e){let t=e.getParameter(e.RENDERER);if(t===`WebKit WebGL`){let n=e.getExtension(`WEBGL_debug_renderer_info`);n&&(t=e.getParameter(n.UNMASKED_RENDERER_WEBGL))}return t}var M=class{canvas;sources=/* @__PURE__ */ new WeakMap;lightweight;gl;solid;depth;ground;packs=/* @__PURE__ */ new Map;faces;motionMesh=!1;instances;corners;shadowTarget;shadowSize;blank;stream=new A;multisampled;resolve;singleSample;constructor(e){this.canvas=e.canvas??document.createElement(`canvas`);let t=this.canvas.getContext(`webgl2`,{alpha:!0,antialias:!0,preserveDrawingBuffer:!!e.canvas,premultipliedAlpha:!0,powerPreference:`high-performance`,failIfMajorPerformanceCaveat:!0}),n=t??this.canvas.getContext(`webgl2`,{alpha:!0,antialias:!1,preserveDrawingBuffer:!!e.canvas});if(!n)throw Error(`WebGL 2 unavailable`);let r=j(n);this.lightweight=!t||/swiftshader|llvmpipe|softpipe|software|basic render/i.test(r),/swiftshader/i.test(r)&&(this.faces=new S(n)),this.gl=n,this.multisampled=!!n.getContextAttributes()?.antialias,this.canvas.addEventListener(`webglcontextlost`,e.onLost,{once:!0});let i=this.lightweight?4:e.detailed?14:8;this.solid=new k(n,`#version 300 es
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
`,w(i)),this.depth=new k(n,`#version 300 es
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
`,`#version 300 es
  precision mediump float;
  void main() {}
`),this.ground=new k(n,`#version 300 es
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
`,T(i)),this.lightweight&&(this.resolve=new k(n,`#version 300 es
  layout(location = 0) in vec2 a_corner;
  void main() { gl_Position = vec4(a_corner, 0., 1.); }
`,`#version 300 es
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
`),this.singleSample={target:n.createFramebuffer(),color:n.createTexture(),depth:n.createRenderbuffer(),width:0,height:0}),this.instances=n.createBuffer(),this.corners=n.createVertexArray(),n.bindVertexArray(this.corners),n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),n.STATIC_DRAW),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0),n.bindVertexArray(null),this.shadowSize=this.lightweight?512:e.detailed?2048:1024;let a=n.createTexture();n.activeTexture(n.TEXTURE0),n.bindTexture(n.TEXTURE_2D,a),n.texStorage2D(n.TEXTURE_2D,1,n.DEPTH_COMPONENT24,this.shadowSize,this.shadowSize);for(let[e,t]of[[n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE],[n.TEXTURE_COMPARE_FUNC,n.LEQUAL],[n.TEXTURE_MIN_FILTER,n.NEAREST],[n.TEXTURE_MAG_FILTER,n.NEAREST],[n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE],[n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE]])n.texParameteri(n.TEXTURE_2D,e,t);this.shadowTarget=n.createFramebuffer(),n.bindFramebuffer(n.FRAMEBUFFER,this.shadowTarget),n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,a,0),n.drawBuffers([n.NONE]),n.bindFramebuffer(n.FRAMEBUFFER,null),this.blank=n.createTexture(),n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,this.blank),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,/* @__PURE__ */ new Uint8Array(4))}get lost(){return this.gl.isContextLost()}async compile(){let{gl:e}=this,t=e.getExtension(`KHR_parallel_shader_compile`),n=[this.solid,this.depth,this.ground];this.resolve&&n.push(this.resolve);let r=performance.now()+4e3;for(;t&&performance.now()<r&&!n.every(({handle:n})=>e.getProgramParameter(n,t.COMPLETION_STATUS_KHR));)await new Promise(e=>setTimeout(e,16));if(!n.every(e=>e.ready))throw Error(`Shaders did not link`)}upload(e){let t=this.packs.get(e);if(t)return t;let{gl:n}=this,r=n.createVertexArray();n.bindVertexArray(r),n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,e.vertices,n.STATIC_DRAW),n.vertexAttribPointer(0,3,n.UNSIGNED_SHORT,!1,16,0),n.vertexAttribPointer(1,2,n.UNSIGNED_BYTE,!1,16,6),n.vertexAttribPointer(2,3,n.BYTE,!0,16,8),n.vertexAttribPointer(3,3,n.UNSIGNED_BYTE,!0,16,12);let i=n.createBuffer();n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,i),n.bufferData(n.ELEMENT_ARRAY_BUFFER,e.indices,n.STATIC_DRAW);for(let e=0;e<8;e++)n.enableVertexAttribArray(e);for(let e=4;e<8;e++)n.vertexAttribDivisor(e,1);n.bindBuffer(n.ARRAY_BUFFER,this.instances);let a={array:r,indices:i};return this.packs.set(e,a),a}picture(e,t){let{gl:n}=this,r=t??n.createTexture();if(this.lightweight&&typeof HTMLCanvasElement<`u`&&e instanceof HTMLCanvasElement&&this.sources.set(r,e),n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,r),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!0),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,n.RGBA,n.UNSIGNED_BYTE,e),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!1),n.generateMipmap(n.TEXTURE_2D),!t){let e=n.getExtension(`EXT_texture_filter_anisotropic`);e&&n.texParameteri(n.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR_MIPMAP_LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE)}return r}deletePicture(e){e&&(this.sources.delete(e),this.gl.deleteTexture(e))}bindTarget(){let{gl:e,singleSample:t,canvas:n}=this;if(e.bindFramebuffer(e.FRAMEBUFFER,t?.target??null),!t||n.width===t.width&&n.height===t.height)return;let{width:r,height:i}=n;e.activeTexture(e.TEXTURE2),e.bindTexture(e.TEXTURE_2D,t.color),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,r,i,0,e.RGBA,e.UNSIGNED_BYTE,null),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t.color,0),e.bindRenderbuffer(e.RENDERBUFFER,t.depth),e.renderbufferStorage(e.RENDERBUFFER,e.DEPTH_COMPONENT24,r,i),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.RENDERBUFFER,t.depth),t.width=r,t.height=i}render(n,i,a,s,c=!1,u=!1){let{gl:m}=this;if(this.lost)return;let h=Math.max(a,this.canvas.width),g=Math.max(s,this.canvas.height);(this.lightweight&&!c||h*g>5e6)&&(this.canvas.width>a&&(this.canvas.width=a),this.canvas.height>s&&(this.canvas.height=s)),this.canvas.width<a&&(this.canvas.width=a),this.canvas.height<s&&(this.canvas.height=s),this.motionMesh=this.lightweight&&!c;let{focus:_,light:v,camera:y}=n,b=o(v.key),x=_.radius*2,S=p(f(_.radius,1,x*2),l(t(_.center,r(b,x)),_.center,Math.abs(b.y)>.98?e(0,0,1):e(0,1,0))),C=d(y,a/s),w=v.softness/(_.radius*2),{stream:T}=this;c?this.faces?.suspend():this.faces?.update(C,S,a,s,this.shadowSize);let E=T.fill(i,C,S);if(E&&(m.bindBuffer(m.ARRAY_BUFFER,this.instances),m.bufferData(m.ARRAY_BUFFER,T.data,m.STREAM_DRAW,0,E)),m.enable(m.DEPTH_TEST),m.enable(m.CULL_FACE),m.disable(m.BLEND),m.depthMask(!0),m.bindFramebuffer(m.FRAMEBUFFER,this.shadowTarget),m.viewport(0,0,this.shadowSize,this.shadowSize),m.clear(m.DEPTH_BUFFER_BIT),m.enable(m.POLYGON_OFFSET_FILL),m.polygonOffset(1.6,3),m.useProgram(this.depth.handle),m.uniformMatrix4fv(this.depth.at(`u_viewProjection`),!1,S),i.forEach((e,t)=>{let{shadowFirst:n,shadowCount:r}=T.batches[t];r&&this.instanced(this.depth,e,n,r)}),m.disable(m.POLYGON_OFFSET_FILL),u)return this.refine(s,(e,t)=>this.color(n,i,a,s,c,C,S,b,w,e,t));this.color(n,i,a,s,c,C,S,b,w,0,s)}async refine(e,t){let{gl:n}=this,r=Math.ceil(e/16);for(let i=0;i<e;i+=r){let a=n.fenceSync(n.SYNC_GPU_COMMANDS_COMPLETE,0);if(!a)throw Error(`Still fence unavailable`);n.flush();try{for(;;){let e=n.clientWaitSync(a,0,0);if(e===n.WAIT_FAILED||this.lost)throw Error(`Lost still context`);if(e!==n.TIMEOUT_EXPIRED)break;await new Promise(e=>setTimeout(e,4))}}finally{n.deleteSync(a)}t(i,Math.min(r,e-i))}n.disable(n.SCISSOR_TEST)}color(t,n,r,i,s,c,l,u,d,f,p){let{gl:h,solid:g,stream:_}=this,{focus:v,light:y,camera:b}=t,x=p===i?void 0:c.slice();if(x){let e=i/(p+4),t=(i-2*f-p)/(p+4);for(let n=1;n<16;n+=4)x[n]=e*c[n]+t*c[n+2];h.disable(h.BLEND),h.enable(h.DEPTH_TEST)}let S=s&&this.multisampled?void 0:this.resolve;if(S?this.bindTarget():h.bindFramebuffer(h.FRAMEBUFFER,null),h.viewport(0,0,r,i),h.scissor(0,f,r,p),h.enable(h.SCISSOR_TEST),h.clearColor(0,0,0,0),h.clear(h.COLOR_BUFFER_BIT|h.DEPTH_BUFFER_BIT),p===i&&h.disable(h.SCISSOR_TEST),h.useProgram(g.handle),h.activeTexture(h.TEXTURE1),h.uniform1i(g.at(`u_shadowMap`),0),h.uniform1i(g.at(`u_picture`),1),h.uniformMatrix4fv(g.at(`u_viewProjection`),!1,c),h.uniformMatrix4fv(g.at(`u_light`),!1,l),h.uniform1f(g.at(`u_lift`),v.radius*2.4/this.shadowSize),h.uniform1f(g.at(`u_softness`),d),h.uniform1f(g.at(`u_exposure`),y.exposure),g.vector(`u_eye`,b.eye),g.vector(`u_key`,u),g.vector(`u_keySide`,o(a(e(0,1,0),u))),g.vector(`u_keyColor`,y.keyColor),g.vector(`u_sky`,y.sky),g.vector(`u_floor`,y.floor),g.vector(`u_boxes`,y.boxes),g.vector(`u_lantern`,y.lantern?.at??O),g.vector(`u_lanternColor`,y.lantern?.color??O),h.uniform1f(g.at(`u_lanternReach`),y.lantern?.reach??1),n.forEach((e,t)=>{let{first:n,count:r}=_.batches[t];!e.glass&&r&&(x&&e.instances.every(t=>m(x,t.at,e.mesh.min,e.mesh.size))||this.instanced(g,e,n,r))}),h.enable(h.BLEND),h.blendFunc(h.ONE,h.ONE_MINUS_SRC_ALPHA),h.depthMask(!1),t.ground&&this.floor(t.ground,c,l,d),n.some(({glass:e})=>e)&&(h.useProgram(g.handle),n.forEach((e,t)=>{let{first:n,count:r}=_.batches[t];e.glass&&r&&(x&&e.instances.every(t=>m(x,t.at,e.mesh.min,e.mesh.size))||this.instanced(g,e,n,r))})),h.depthMask(!0),S){if(x){let e=E(f,i);h.scissor(0,e,r,E(f+p,i)-e)}h.bindFramebuffer(h.FRAMEBUFFER,null),h.disable(h.BLEND),h.disable(h.DEPTH_TEST),h.useProgram(S.handle),h.uniform1i(S.at(`u_frame`),2),h.uniform2i(S.at(`u_last`),r-1,i-1),h.bindVertexArray(this.corners),h.drawArrays(h.TRIANGLE_STRIP,0,4)}}present(e,t,n){e.clearRect(0,0,t,n),e.drawImage(this.canvas,0,this.canvas.height-n,t,n,0,0,t,n)}instanced(e,t,n,r){let i=n*16*4,{gl:a}=this,{pack:o,picture:s}=t,c=this.motionMesh&&t.mesh.motion?t.mesh.motion:t.mesh,{array:l,indices:u}=this.upload(o);a.bindVertexArray(l);for(let e=0;e<4;e++)a.vertexAttribPointer(4+e,4,a.FLOAT,!1,64,i+e*16);if(e.vector(`u_min`,c.min),a.uniform3f(e.at(`u_size`),c.size.x/h,c.size.y/h,c.size.z/h),e===this.solid&&(a.bindTexture(a.TEXTURE_2D,s?.texture??this.blank),a.uniform1i(e.at(`u_hasPicture`),+!!s),s&&(a.uniform4f(e.at(`u_across`),...s.across),a.uniform4f(e.at(`u_upward`),...s.upward),a.uniform4f(e.at(`u_pictureArea`),...s.area??[0,0,1,1]))),r===1&&this.faces?.draw(t,this.stream.data,n*16,e===this.depth,u,c))return;let d=o.indices.BYTES_PER_ELEMENT;a.drawElementsInstanced(a.TRIANGLES,c.count,d===2?a.UNSIGNED_SHORT:a.UNSIGNED_INT,c.first*d,r)}floor(e,t,n,r){let{gl:i}=this,a=this.ground;i.useProgram(a.handle),i.disable(i.CULL_FACE),i.uniform1i(a.at(`u_shadowMap`),0),i.uniformMatrix4fv(a.at(`u_viewProjection`),!1,t),i.uniformMatrix4fv(a.at(`u_light`),!1,n),i.uniform4f(a.at(`u_plane`),e.center.x,e.y,e.center.z,e.radius),i.uniform4f(a.at(`u_shade`),e.color.x,e.color.y,e.color.z,e.strength),i.uniform4f(a.at(`u_foot`),...e.foot??[0,0,0,0]),i.uniform1f(a.at(`u_softness`),r),i.uniform1f(a.at(`u_depth`),e.depth??1e6),i.bindVertexArray(this.corners),i.drawArrays(i.TRIANGLE_STRIP,0,4),i.enable(i.CULL_FACE)}};let N=self;N.onmessage=async({data:e})=>{try{let{width:t,height:n,shot:r,draws:i}=e,a=new OffscreenCanvas(t,n),o=new M({canvas:a,detailed:!1,onLost:()=>N.postMessage(null)});await o.compile();let s=i.map(({picture:e,...t})=>({...t,picture:e&&{...e,texture:o.picture(e.texture)}}));if(await o.render(r,s,t,n,!0,!0),o.lost)throw Error(`Lost still context`);let c=a.transferToImageBitmap(),l=new OffscreenCanvas(24,24).getContext(`2d`,{willReadFrequently:!0});if(l.drawImage(c,0,0,24,24),!l.getImageData(0,0,24,24).data.some((e,t)=>t%4==3&&e>8))throw Error(`Empty still`);N.postMessage(c,[c])}catch{N.postMessage(null)}}})();