import{C as e,I as t,S as n,V as r,_ as i,b as a,bt as o,f as s,ft as c,g as l,tt as u,v as d,wt as f,y as p}from"./runtime-dom.esm-bundler-BvYQdX7K.js";import{t as m}from"./BaseButton-Cwhyk248.js";import{t as h}from"./BaseDialog-DUub1Pc2.js";import{t as g}from"./IconLayers-WiPkWo7o.js";import{t as _}from"./IconPlay-CRQ1MbEG.js";import{A as v,n as y,o as b,p as x,t as S}from"./copy-DVjDDgmK.js";import{t as C}from"./visual-B4FQqam6.js";import{r as w}from"./control-wire-DJkLVy05.js";var T={__name:`StageStudioFrame`,props:{base:{}},emits:[`attach`],setup(e,{emit:t}){let n=t,i=new URL(`index.html?embed=1&examples=0`,new URL(e.base??`studio/`,document.baseURI)).href;function s(e){let t=e.target;t instanceof HTMLIFrameElement&&t.contentWindow&&n(`attach`,t.contentWindow)}return(e,t)=>(r(),a(`iframe`,{title:`Stage Engine`,sandbox:`allow-scripts allow-downloads`,referrerpolicy:`no-referrer`,src:o(i),onLoad:s},null,40,[`src`]))}},E=`<script setup>
defineProps({ text: String, kind: String, event: String, accent: String })
<\/script>
<template>
  <article :data-caption="event" :data-accent="accent">
    <span>{{ kind }}</span><strong>{{ text }}</strong>
  </article>
</template>
<style>[data-caption] {
  --caption-accent: #ffcc61;
  display: grid;
  box-sizing: border-box;
  width: fit-content;
  max-width: 100%;
  padding: clamp(8px, 3vw, 18px) clamp(10px, 4vw, 24px);
  gap: 4px;
  border-inline-start: 5px solid var(--caption-accent);
  border-radius: 4px 12px 12px 4px;
  background: #11131ef2;
  color: #fff;
  font: 600 clamp(15px, 4vw, 26px)/1.25 system-ui, sans-serif;
  overflow-wrap: anywhere;
}
[data-caption][data-accent='mint'] { --caption-accent: #65f4d8; }
[data-caption][data-accent='pink'] { --caption-accent: #ff92b4; }
[data-caption] span {
  font-size: 0.7em;
  color: var(--caption-accent);
  letter-spacing: 0.04em;
}
[data-caption] strong {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
}
</style>`;function D(e,t,n){if(!v.test(e.document))return C(e,t,n);let r=x(e,t);if(!r)throw Error(`Invalid caption`);return{version:1,name:n,width:640,height:180,components:{Caption:{source:E}},scenes:[{id:t,start:{signal:t},duration:r.durationMs,layers:[{id:`alert`,component:`Caption`,props:{event:t,kind:n,accent:r.accent,text:{$from:`text`,default:r.text}}}]}]}}function O(e,t){if(!w(e)||e.version!==1||!Array.isArray(e.scenes))return;let n=e.scenes.find(e=>w(e)&&e.id===t);if(!w(n)||!w(n.start)||n.start.signal!==t||!Array.isArray(n.layers))return;let r=n.layers.find(e=>w(e)&&e.id===`alert`);if(!w(r)||!w(r.props))return;let i=r.props.accent,a=y.find(e=>e===i),o=b.find(e=>e*1e3===n.duration);if(a&&o)return{accent:a,seconds:o}}var k={__name:`StageStudio`,props:{locale:{},text:{},trigger:{},settings:{},disabled:{type:Boolean}},emits:[`apply`],setup(v,{emit:y}){let b=y,x=v,C=c(!1),w=c(!1),E=c(!1),k=c(),A=l(()=>{let e=x.settings[x.trigger];return k.value&&(k.value.accent!==e.accent||k.value.seconds!==e.seconds)}),j;function M(){j?.close(),j=void 0,C.value=w.value=E.value=!1,k.value=void 0}t(M);function N(e){j?.close();let{locale:t,settings:n,trigger:r}=x,i=function(e,t,n){let{port1:r,port2:i}=new MessageChannel;return r.onmessage=n,e.postMessage({type:`stage:project:v1`,document:t.document,example:t.example,locale:t.locale,selection:t.selection},`*`,[i]),r}(e,{locale:t,document:D(n,r,S[t][r])},({data:e})=>{i===j&&(e?.type===`error`&&(E.value=!0),e?.type===`project`&&(w.value=!0,k.value=O(e.document,r)))});j=i}function P(){k.value&&A.value&&!x.disabled&&(b(`apply`,k.value),M())}return(t,c)=>(r(),a(s,null,[e(m,{disabled:v.disabled,onClick:c[0]||=e=>C.value=!0},{icon:u(()=>[e(g)]),default:u(()=>[n(`Stage Studio `)]),_:1},8,[`disabled`]),C.value?(r(),d(h,{key:0,open:!0,"mobile-fullscreen":``,width:1360,title:`Stage Studio`,"onUpdate:open":c[1]||=e=>!e&&M()},{default:u(()=>[i(`div`,{class:`web-studio`},[E.value?(r(),a(`p`,{key:0,role:`alert`},f(v.text.overlayFailed),1)):(r(),d(T,{key:1,base:o(`../demo/studio/`),onAttach:N},null,8,[`base`])),i(`div`,{class:`web-studio__tools`},[i(`span`,null,f(v.text.studioHint),1),e(m,{disabled:!w.value,onClick:c[2]||=e=>o(j)?.postMessage({type:`test`})},{icon:u(()=>[e(_)]),default:u(()=>[n(f(v.text.preview),1)]),_:1},8,[`disabled`]),e(m,{variant:`primary`,disabled:!A.value||v.disabled,onClick:P},{default:u(()=>[n(f(v.text.applyStyle),1)]),_:1},8,[`disabled`])])])]),_:1})):p(``,!0)],64))}};export{k as default};