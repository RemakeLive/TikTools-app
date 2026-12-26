import{n as e,r as t,t as n}from"./main-Dr4zLWGg.js";import{D as r,O as i,T as a,a as o,h as s,m as c,n as l,p as u,v as d,w as f}from"./math-BMHFryru.js";var p=5e6;function m(e,t,n,r,i){let a=Math.max(1,e,t),o=Math.max(1,e*t),s=r?800/a:Math.min(4096/a,Math.sqrt(p/o)),c=Math.min(n,3,s);if(i===void 0)return c;let l=Math.min(c,r?1.125:2),u=r?l*.68:Math.min(1.25,l*.8);return Math.max(u,l*i)}var h=class{quality=1;slow=0;trial=0;sample(e){if(e<=0)return this.quality;let t=Math.min(5,Math.max(1,Math.floor(e/.05)));if(this.trial+=t,e>1/42&&(this.slow+=t),this.trial>=20&&this.slow>this.trial*.7)this.quality=Math.max(.5,this.quality-.25);else if(this.trial>=60)this.slow<this.trial*.1&&(this.quality=Math.min(1,this.quality+.25));else return this.quality;return this.trial=this.slow=0,this.quality}},g=16383,_=e=>e>>>1^-(e&1),v=new Int8Array(196608),y=new Uint8Array(65536);function b(e,t){let n=e*256+t,r=n*3;if(y[n])return r;let i=e/127.5-1,a=t/127.5-1,o=1-Math.abs(i)-Math.abs(a);o<0&&([i,a]=[(1-Math.abs(a))*Math.sign(i||1),(1-Math.abs(i))*Math.sign(a||1)]);let s=127/Math.hypot(i,a,o);return v[r]=i*s,v[r+1]=a*s,v[r+2]=o*s,y[n]=1,r}function x(e){let t=new Uint8Array(e),n=new DataView(e).getUint32(0,!0),i=JSON.parse(new TextDecoder().decode(t.subarray(4,4+n))),a=i.reduce((e,t)=>e+t.vertices,0),o=new Uint32Array(i.reduce((e,t)=>e+t.indices,0)),s=new ArrayBuffer(a*16),c=new DataView(s),l=new Map,u=4+n,d=0,f=0;for(let e of i){let n=0;for(let r=0;r<e.indices;r++){let e=0,i=0,a;do a=t[u++],e|=(a&127)<<i,i+=7;while(a>127);o[d+r]=f+n-e,e===0&&n++}let i=e.vertices,a=e=>t.subarray(u+e*i,u+(e+1)*i),[s,p,m,h,g,y]=[a(0),a(1),a(2),a(3),a(4),a(5)],[x,S,C]=[a(6),a(7),a(8)],[w,T,E,D,O,k]=[0,0,0,0,0,0],A=0;for(let[t,n,r]of e.parts){let e=parseInt(n.slice(1),16);for(let n=A+t;A<n;A++){w+=_(s[A]|p[A]<<8),T+=_(m[A]|h[A]<<8),E+=_(g[A]|y[A]<<8),D=D+x[A]&255,O=O+S[A]&255,k=k+C[A]&255;let t=b(D,O),n=(f+A)*16;c.setUint16(n,w,!0),c.setUint16(n+2,T,!0),c.setUint16(n+4,E,!0),c.setUint8(n+6,r),c.setUint8(n+7,k),c.setInt8(n+8,v[t]),c.setInt8(n+9,v[t+1]),c.setInt8(n+10,v[t+2]),c.setUint8(n+12,e>>16),c.setUint8(n+13,e>>8&255),c.setUint8(n+14,e&255)}}l.set(e.name,{name:e.name,first:d,count:e.indices,min:r(...e.min),size:r(...e.size)}),u+=i*9,d+=e.indices,f+=i}return{meshes:l,vertices:s,indices:o}}async function S(e){let t=await fetch(e,{priority:`low`});if(!t.ok||!t.body)throw Error(`${e}: ${t.status}`);let n=t.body.pipeThrough(new DecompressionStream(`gzip`));return x(await new Response(n).arrayBuffer())}async function C(e){if(typeof Worker!=`function`)return S(e);let t,n;try{t=new Worker(new URL(`/TikTools-app/landing/landing-assets/model-worker-B2OedYtL.js`,``+import.meta.url),{type:`module`});let r=t;return await new Promise((t,i)=>{r.onmessage=e=>{`error`in e.data?i(Error(e.data.error)):t(e.data)},r.onerror=()=>i(Error(`Model worker failed`)),r.onmessageerror=()=>i(Error(`Model worker message failed`)),n=setTimeout(()=>i(Error(`Model worker timed out`)),3e4),r.postMessage(new URL(e,location.href).href)})}catch{return S(e)}finally{clearTimeout(n),t?.terminate()}}var w=e=>`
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
`,T=`#version 300 es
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
`,E=e=>`#version 300 es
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
  ${w(e)}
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
`,D=`#version 300 es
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
`,O=`#version 300 es
  precision mediump float;
  void main() {}
`,k=`#version 300 es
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
`,A=e=>`#version 300 es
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
  ${w(e)}
  void main() {
    float dark = 1. - lit(v_shadow, u_softness * 1.6);
    if (u_foot.z > 0.) {
      vec2 d = max(abs(v_place) - u_foot.xy, 0.);
      dark = 1. - (1. - dark) * (1. - u_foot.w * exp(-dot(d, d) / (u_foot.z * u_foot.z)));
    }
    float cover = dark * u_shade.a * (1. - smoothstep(.4, 1., length(v_corner))) * (1. - smoothstep(u_depth * .6, u_depth, abs(v_place.y)));
    o_color = vec4(pow(u_shade.rgb, vec3(1. / 2.2)) * cover, cover);
  }
`,j=`#version 300 es
  layout(location = 0) in vec2 a_corner;
  void main() { gl_Position = vec4(a_corner, 0., 1.); }
`,M=`#version 300 es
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
`,N=16,P=4e3,F=r(1,1,1),I=r(),L=class{gl;handle;places=new Map;constructor(e,t,n){this.gl=e,this.handle=e.createProgram();for(let[r,i]of[[e.VERTEX_SHADER,t],[e.FRAGMENT_SHADER,n]]){let t=e.createShader(r);if(!t)throw Error(`WebGL context lost`);e.shaderSource(t,i),e.compileShader(t),e.attachShader(this.handle,t)}e.linkProgram(this.handle)}get ready(){let{gl:e,handle:t}=this;if(e.getProgramParameter(t,e.LINK_STATUS))return!0;let n=(e.getAttachedShaders(t)??[]).map(t=>e.getShaderInfoLog(t));throw Error([e.getProgramInfoLog(t),...n].filter(Boolean).join(`
`))}at(e){let t=this.places.get(e);return t===void 0&&this.places.set(e,t=this.gl.getUniformLocation(this.handle,e)),t}vector(e,{x:t,y:n,z:r}){this.gl.uniform3f(this.at(e),t,n,r)}},R=class{data=new Float32Array(1024);batches=[];casters=[];fill(e,t,n){let r=e.reduce((e,t)=>e+t.instances.length,0)*2*N;this.data.length<r&&(this.data=new Float32Array(r*2));let{casters:i,batches:a}=this,o=0;for(let r=0;r<e.length;r++){let{mesh:c,glass:l,casts:u,instances:d}=e[r],f=a[r]??={first:0,count:0,shadowFirst:0,shadowCount:0};f.first=o;let p=!0;for(let e of d){let r=!s(t,e.at,c.min,c.size),a=!l&&u!==!1&&!s(n,e.at,c.min,c.size);r&&this.write(o++,e),a&&i.push(e),r!==a&&(p=!1)}if(f.count=o-f.first,f.shadowCount=i.length,f.shadowFirst=p?f.first:o,!p)for(let e of i)this.write(o++,e);i.length=0}return o*N}write(e,{at:t,tint:n=F,glow:r=0}){let i=e*N,a=this.data;a[i]=t.xx,a[i+1]=t.xy,a[i+2]=t.xz,a[i+3]=t.x,a[i+4]=t.yx,a[i+5]=t.yy,a[i+6]=t.yz,a[i+7]=t.y,a[i+8]=t.zx,a[i+9]=t.zy,a[i+10]=t.zz,a[i+11]=t.z,a[i+12]=n.x,a[i+13]=n.y,a[i+14]=n.z,a[i+15]=r}};function z(e){let t=e.getParameter(e.RENDERER);if(t===`WebKit WebGL`){let n=e.getExtension(`WEBGL_debug_renderer_info`);n&&(t=e.getParameter(n.UNMASKED_RENDERER_WEBGL))}return/swiftshader|llvmpipe|softpipe|software|basic render/i.test(t)}var B=class{canvas;lightweight;gl;solid;depth;ground;packs=new Map;instances;corners;shadowTarget;shadowSize;blank;stream=new R;multisampled;resolve;singleSample;constructor(e){this.canvas=document.createElement(`canvas`);let t=this.canvas.getContext(`webgl2`,{alpha:!0,antialias:!0,premultipliedAlpha:!0,powerPreference:`high-performance`,failIfMajorPerformanceCaveat:!0}),n=t??this.canvas.getContext(`webgl2`,{alpha:!0,antialias:!1});if(!n)throw Error(`WebGL 2 unavailable`);this.lightweight=!t||z(n),this.gl=n,this.multisampled=!!n.getContextAttributes()?.antialias,this.canvas.addEventListener(`webglcontextlost`,e.onLost,{once:!0});let r=this.lightweight?4:e.detailed?14:8;this.solid=new L(n,T,E(r)),this.depth=new L(n,D,O),this.ground=new L(n,k,A(r)),this.lightweight&&(this.resolve=new L(n,j,M),this.singleSample={target:n.createFramebuffer(),color:n.createTexture(),depth:n.createRenderbuffer(),width:0,height:0}),this.instances=n.createBuffer(),this.corners=n.createVertexArray(),n.bindVertexArray(this.corners),n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),n.STATIC_DRAW),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0),n.bindVertexArray(null),this.shadowSize=this.lightweight?512:e.detailed?2048:1024;let i=n.createTexture();n.activeTexture(n.TEXTURE0),n.bindTexture(n.TEXTURE_2D,i),n.texStorage2D(n.TEXTURE_2D,1,n.DEPTH_COMPONENT24,this.shadowSize,this.shadowSize);for(let[e,t]of[[n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE],[n.TEXTURE_COMPARE_FUNC,n.LEQUAL],[n.TEXTURE_MIN_FILTER,n.NEAREST],[n.TEXTURE_MAG_FILTER,n.NEAREST],[n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE],[n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE]])n.texParameteri(n.TEXTURE_2D,e,t);this.shadowTarget=n.createFramebuffer(),n.bindFramebuffer(n.FRAMEBUFFER,this.shadowTarget),n.framebufferTexture2D(n.FRAMEBUFFER,n.DEPTH_ATTACHMENT,n.TEXTURE_2D,i,0),n.drawBuffers([n.NONE]),n.bindFramebuffer(n.FRAMEBUFFER,null),this.blank=n.createTexture(),n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,this.blank),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,new Uint8Array(4))}get lost(){return this.gl.isContextLost()}async compile(){let{gl:e}=this,t=e.getExtension(`KHR_parallel_shader_compile`),n=[this.solid,this.depth,this.ground];this.resolve&&n.push(this.resolve);let r=performance.now()+P;for(;t&&performance.now()<r&&!n.every(({handle:n})=>e.getProgramParameter(n,t.COMPLETION_STATUS_KHR));)await new Promise(e=>setTimeout(e,16));if(!n.every(e=>e.ready))throw Error(`Shaders did not link`)}upload(e){let t=this.packs.get(e);if(t)return t;let{gl:n}=this,r=n.createVertexArray();n.bindVertexArray(r),n.bindBuffer(n.ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ARRAY_BUFFER,e.vertices,n.STATIC_DRAW),n.vertexAttribPointer(0,3,n.UNSIGNED_SHORT,!1,16,0),n.vertexAttribPointer(1,2,n.UNSIGNED_BYTE,!1,16,6),n.vertexAttribPointer(2,3,n.BYTE,!0,16,8),n.vertexAttribPointer(3,3,n.UNSIGNED_BYTE,!0,16,12),n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,n.createBuffer()),n.bufferData(n.ELEMENT_ARRAY_BUFFER,e.indices,n.STATIC_DRAW);for(let e=0;e<8;e++)n.enableVertexAttribArray(e);for(let e=4;e<8;e++)n.vertexAttribDivisor(e,1);return n.bindBuffer(n.ARRAY_BUFFER,this.instances),this.packs.set(e,r),r}picture(e,t){let{gl:n}=this,r=t??n.createTexture();if(n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,r),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!0),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,n.RGBA,n.UNSIGNED_BYTE,e),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!1),n.generateMipmap(n.TEXTURE_2D),!t){let e=n.getExtension(`EXT_texture_filter_anisotropic`);e&&n.texParameteri(n.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR_MIPMAP_LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE)}return r}deletePicture(e){e&&this.gl.deleteTexture(e)}bindTarget(){let{gl:e,singleSample:t,canvas:n}=this;if(e.bindFramebuffer(e.FRAMEBUFFER,t?.target??null),!t||n.width===t.width&&n.height===t.height)return;let{width:r,height:i}=n;e.activeTexture(e.TEXTURE2),e.bindTexture(e.TEXTURE_2D,t.color),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,r,i,0,e.RGBA,e.UNSIGNED_BYTE,null),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t.color,0),e.bindRenderbuffer(e.RENDERBUFFER,t.depth),e.renderbufferStorage(e.RENDERBUFFER,e.DEPTH_COMPONENT24,r,i),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.RENDERBUFFER,t.depth),t.width=r,t.height=i}render(e,t,n,s,p=!1){let{gl:m}=this;if(this.lost)return;Math.max(n,this.canvas.width)*Math.max(s,this.canvas.height)>5e6&&(this.canvas.width>n&&(this.canvas.width=n),this.canvas.height>s&&(this.canvas.height=s)),this.canvas.width<n&&(this.canvas.width=n),this.canvas.height<s&&(this.canvas.height=s);let{focus:h,light:g,camera:_}=e,v=u(g.key),y=h.radius*2,b=d(c(h.radius,1,y*2),i(l(h.center,a(v,y)),h.center,Math.abs(v.y)>.98?r(0,0,1):r(0,1,0))),x=f(_,n/s),S=g.softness/(h.radius*2),{stream:C}=this,w=C.fill(t,x,b);w&&(m.bindBuffer(m.ARRAY_BUFFER,this.instances),m.bufferData(m.ARRAY_BUFFER,C.data,m.STREAM_DRAW,0,w)),m.enable(m.DEPTH_TEST),m.enable(m.CULL_FACE),m.disable(m.BLEND),m.depthMask(!0),m.bindFramebuffer(m.FRAMEBUFFER,this.shadowTarget),m.viewport(0,0,this.shadowSize,this.shadowSize),m.clear(m.DEPTH_BUFFER_BIT),m.enable(m.POLYGON_OFFSET_FILL),m.polygonOffset(1.6,3),m.useProgram(this.depth.handle),m.uniformMatrix4fv(this.depth.at(`u_viewProjection`),!1,b),t.forEach((e,t)=>{let{shadowFirst:n,shadowCount:r}=C.batches[t];r&&this.instanced(this.depth,e,n,r)}),m.disable(m.POLYGON_OFFSET_FILL);let T=p&&this.multisampled?void 0:this.resolve;T?this.bindTarget():m.bindFramebuffer(m.FRAMEBUFFER,null),m.viewport(0,0,n,s),m.scissor(0,0,n,s),m.enable(m.SCISSOR_TEST),m.clearColor(0,0,0,0),m.clear(m.COLOR_BUFFER_BIT|m.DEPTH_BUFFER_BIT),m.disable(m.SCISSOR_TEST);let{solid:E}=this;m.useProgram(E.handle),m.activeTexture(m.TEXTURE1),m.uniform1i(E.at(`u_shadowMap`),0),m.uniform1i(E.at(`u_picture`),1),m.uniformMatrix4fv(E.at(`u_viewProjection`),!1,x),m.uniformMatrix4fv(E.at(`u_light`),!1,b),m.uniform1f(E.at(`u_lift`),h.radius*2.4/this.shadowSize),m.uniform1f(E.at(`u_softness`),S),m.uniform1f(E.at(`u_exposure`),g.exposure),E.vector(`u_eye`,_.eye),E.vector(`u_key`,v),E.vector(`u_keySide`,u(o(r(0,1,0),v))),E.vector(`u_keyColor`,g.keyColor),E.vector(`u_sky`,g.sky),E.vector(`u_floor`,g.floor),E.vector(`u_boxes`,g.boxes),E.vector(`u_lantern`,g.lantern?.at??I),E.vector(`u_lanternColor`,g.lantern?.color??I),m.uniform1f(E.at(`u_lanternReach`),g.lantern?.reach??1),t.forEach((e,t)=>{let{first:n,count:r}=C.batches[t];!e.glass&&r&&this.instanced(E,e,n,r)}),m.enable(m.BLEND),m.blendFunc(m.ONE,m.ONE_MINUS_SRC_ALPHA),m.depthMask(!1),e.ground&&this.floor(e.ground,x,b,S),t.some(({glass:e})=>e)&&(m.useProgram(E.handle),t.forEach((e,t)=>{let{first:n,count:r}=C.batches[t];e.glass&&r&&this.instanced(E,e,n,r)})),m.depthMask(!0),T&&(m.bindFramebuffer(m.FRAMEBUFFER,null),m.disable(m.BLEND),m.disable(m.DEPTH_TEST),m.useProgram(T.handle),m.uniform1i(T.at(`u_frame`),2),m.uniform2i(T.at(`u_last`),n-1,s-1),m.bindVertexArray(this.corners),m.drawArrays(m.TRIANGLE_STRIP,0,4))}present(e,t,n){e.clearRect(0,0,t,n),e.drawImage(this.canvas,0,this.canvas.height-n,t,n,0,0,t,n)}instanced(e,{pack:t,mesh:n,picture:r},i,a){let o=i*N*4,{gl:s}=this;s.bindVertexArray(this.upload(t));for(let e=0;e<4;e++)s.vertexAttribPointer(4+e,4,s.FLOAT,!1,64,o+e*16);e.vector(`u_min`,n.min),s.uniform3f(e.at(`u_size`),n.size.x/g,n.size.y/g,n.size.z/g),e===this.solid&&(s.bindTexture(s.TEXTURE_2D,r?.texture??this.blank),s.uniform1i(e.at(`u_hasPicture`),+!!r),r&&(s.uniform4f(e.at(`u_across`),...r.across),s.uniform4f(e.at(`u_upward`),...r.upward),s.uniform4f(e.at(`u_pictureArea`),...r.area??[0,0,1,1]))),s.drawElementsInstanced(s.TRIANGLES,n.count,s.UNSIGNED_INT,n.first*4,a)}floor(e,t,n,r){let{gl:i}=this,a=this.ground;i.useProgram(a.handle),i.disable(i.CULL_FACE),i.uniform1i(a.at(`u_shadowMap`),0),i.uniformMatrix4fv(a.at(`u_viewProjection`),!1,t),i.uniformMatrix4fv(a.at(`u_light`),!1,n),i.uniform4f(a.at(`u_plane`),e.center.x,e.y,e.center.z,e.radius),i.uniform4f(a.at(`u_shade`),e.color.x,e.color.y,e.color.z,e.strength),i.uniform4f(a.at(`u_foot`),...e.foot??[0,0,0,0]),i.uniform1f(a.at(`u_softness`),r),i.uniform1f(a.at(`u_depth`),e.depth??1e6),i.bindVertexArray(this.corners),i.drawArrays(i.TRIANGLE_STRIP,0,4),i.enable(i.CULL_FACE)}},V={gifts:`/TikTools-app/landing/landing-assets/gifts-CHhuN5ZC.bin`,machine:`/TikTools-app/landing/landing-assets/machine-BWEDLprI.bin`,shelf:`/TikTools-app/landing/landing-assets/shelf-C0Aqt0F9.bin`},H=6,U=.05,W=class{renderer;packs=new Map;slots=new Map;frame=0;last=0;stalled=0;views=new IntersectionObserver(e=>{for(let{target:t,isIntersecting:n}of e){let e=this.slots.get(t);e&&e.visible!==n&&(e.visible=n,this.trySlot(e,()=>{n?(this.fit(e),e.scene.enter?.()):(e.scene.leave?.(),e.canvas.width=e.canvas.height=1)}))}this.wake()},{rootMargin:`12% 0%`});sizes=new ResizeObserver(e=>{for(let{target:t}of e){let e=this.slots.get(t);e?.visible&&this.trySlot(e,()=>this.fit(e))}this.wake()});constructor(r){this.renderer=new B({detailed:matchMedia(`(min-width: 760px)`).matches,onLost:r}),t([n,e],()=>this.repaint());let i=()=>{matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(`change`,()=>{for(let e of this.slots.values())e.visible&&this.trySlot(e,()=>this.fit(e));this.wake(),i()},{once:!0})};i(),document.addEventListener(`visibilitychange`,()=>{document.hidden?(cancelAnimationFrame(this.frame),this.frame=0):this.repaint()})}pack(e){let t=this.packs.get(e);return t||this.packs.set(e,t=C(V[e])),t}mount(e,t,n){let r=e.getContext(`2d`);if(!r)throw Error(`2D canvas is not available`);let i={canvas:e,context:r,scene:t,size:{width:0,height:0},budget:new h,contacts:[],visible:!1,dirty:!0,blank:0,onFailure:n};this.slots.set(e,i);try{this.fit(i)}catch(e){throw this.unmount(i),e}this.sizes.observe(e),this.views.observe(e);let a=this;return{get predicting(){return a.stalled===0},contact:e=>{this.stalled?i.contacts.push(e):e()},wake:()=>{this.slots.get(e)===i&&(i.dirty=!0,i.visible&&this.wake())},dispose:()=>this.unmount(i)}}unmount(e){this.slots.get(e.canvas)===e&&(this.slots.delete(e.canvas),this.sizes.unobserve(e.canvas),this.views.unobserve(e.canvas))}trySlot(e,t){try{t()}catch{this.unmount(e),e.onFailure()}}repaint(){for(let e of this.slots.values())e.dirty=!0;this.wake()}fit(e,t=e.canvas.clientWidth,n=e.canvas.clientHeight){let{canvas:r,size:i}=e,a=m(t,n,devicePixelRatio,this.renderer.lightweight,e.quality),o=Math.max(1,Math.round(t*a)),s=Math.max(1,Math.round(n*a));r.width!==o&&(r.width=o),r.height!==s&&(r.height=s),e.dirty=!0,(t!==i.width||n!==i.height)&&(e.size={width:t,height:n},e.scene.resize?.(e.size))}wake(){this.frame||document.hidden||(this.last=performance.now(),this.frame=requestAnimationFrame(this.tick))}tick=e=>{this.frame=0;let t=Math.max(0,(e-this.last)/1e3);this.last=e,this.stalled=t>U?3:Math.max(0,this.stalled-1);let r=!1;for(let e of this.slots.values())e.visible&&e.size.width&&this.trySlot(e,()=>{let i=e.scene.update(Math.min(t,U),n.value),a=i===`move`?e.budget.sample(t):void 0;a!==e.quality&&(e.quality=a,this.fit(e,e.size.width,e.size.height)),i===`move`&&(e.dirty=!0),e.dirty&&i!==`work`&&this.paint(e);for(let t of e.contacts)t();e.contacts.length=0,r||=i!==`rest`||e.dirty});r&&!document.hidden&&(this.frame||=requestAnimationFrame(this.tick))};paint(e){let{canvas:t,context:n,scene:r,size:i}=e,{width:a,height:o}=t,{shot:s,draws:c}=r.shoot(i);if(this.renderer.render(s,c,a,o,e.quality===void 0),this.renderer.present(n,a,o),e.dirty=!1,e.blank!==void 0&&r.solid?.()){if(this.painted(t))e.blank=void 0;else if(++e.blank>=H)throw Error(`The browser draws an empty scene`);else e.dirty=!0}}painted(e){let t=document.createElement(`canvas`);t.width=t.height=48;let n=t.getContext(`2d`,{willReadFrequently:!0});n.drawImage(e,0,0,48,48);let{data:r}=n.getImageData(0,0,48,48);for(let e=3;e<r.length;e+=4)if(r[e]>8)return!0;return!1}},G;function K(e){return G??=(async()=>{if(navigator.connection?.saveData||!(`DecompressionStream`in window))return null;try{let t=new W(e);return t.renderer.lightweight?await t.renderer.compile():await Promise.all([t.renderer.compile(),t.pack(`gifts`)]),t}catch{return null}})()}export{W as Studio,K as openStudio};