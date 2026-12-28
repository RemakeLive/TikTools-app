import{C as e,H as t,L,Ot as u,_,b,f,ht as s,rt as c,v,w,wt as d,x,y}from"./runtime-dom.esm-bundler-CGI1Nald.js";import{t as m}from"./BaseButton-BBo5VHtq.js";import{t as h}from"./BaseDialog-DiR7flnz.js";import{t as g}from"./IconLayers-CMQrdJMT.js";import{t as i}from"./IconPlay-k5zWx7cg.js";import{A,n,o,p,t as S}from"./copy-C4oNLEH4.js";import{t as C}from"./visual-v9kXyz_E.js";import{r}from"./control-wire-DJkLVy05.js";var T={__name:`StageStudioFrame`,props:{base:{}},emits:[`attach`],setup(e,{emit:L}){let u=L,_=new URL(`index.html?embed=1&examples=0`,new URL(e.base??`studio/`,document.baseURI)).href;function b(e){let t=e.target;t instanceof HTMLIFrameElement&&t.contentWindow&&u(`attach`,t.contentWindow)}return(e,L)=>(t(),x(`iframe`,{title:`Stage Engine`,sandbox:`allow-scripts allow-downloads`,referrerpolicy:`no-referrer`,src:d(_),onLoad:b},null,40,[`src`]))}},E=`<script setup>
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
</style>`,D={__name:`StageStudio`,props:{locale:{},text:{},trigger:{},settings:{},disabled:{type:Boolean}},emits:[`apply`],setup(D,{emit:O}){let k=O,l=D,j=s(!1),M=s(!1),N=s(!1),P=s(),F=_(()=>{let e=l.settings[l.trigger];return P.value&&(P.value.accent!==e.accent||P.value.seconds!==e.seconds)}),I;function a(){I?.close(),I=void 0,j.value=M.value=N.value=!1,P.value=void 0}L(a);function R(e){I?.close();let{locale:t,settings:L,trigger:u}=l,_=function(e,t,L){let{port1:u,port2:_}=new MessageChannel;return u.onmessage=L,e.postMessage({type:`stage:project:v1`,document:t.document,example:t.example,locale:t.locale,selection:t.selection},`*`,[_]),u}(e,{locale:t,document:function(e,t,L){if(!A.test(e.document))return C(e,t,L);let u=p(e,t);if(!u)throw Error(`Invalid caption`);return{version:1,name:L,width:640,height:180,components:{Caption:{source:E}},scenes:[{id:t,start:{signal:t},duration:u.durationMs,layers:[{id:`alert`,component:`Caption`,props:{event:t,kind:L,accent:u.accent,text:{$from:`text`,default:u.text}}}]}]}}(L,u,S[t][u])},({data:e})=>{_===I&&(e?.type===`error`&&(N.value=!0),e?.type===`project`&&(M.value=!0,P.value=function(e,t){if(!r(e)||e.version!==1||!Array.isArray(e.scenes))return;let L=e.scenes.find(e=>r(e)&&e.id===t);if(!r(L)||!r(L.start)||L.start.signal!==t||!Array.isArray(L.layers))return;let u=L.layers.find(e=>r(e)&&e.id===`alert`);if(!r(u)||!r(u.props))return;let _=u.props.accent,b=n.find(e=>e===_),f=o.find(e=>e*1e3===L.duration);if(b&&f)return{accent:b,seconds:f}}(e.document,u)))});I=_}function z(){P.value&&F.value&&!l.disabled&&(k(`apply`,P.value),a())}return(L,_)=>(t(),x(f,null,[w(m,{disabled:D.disabled,onClick:_[0]||=e=>j.value=!0},{icon:c(()=>[w(g)]),default:c(()=>[e(`Stage Studio `)]),_:1},8,[`disabled`]),j.value?(t(),y(h,{key:0,open:!0,"mobile-fullscreen":``,width:1360,title:`Stage Studio`,"onUpdate:open":_[1]||=e=>!e&&a()},{default:c(()=>[v(`div`,{class:`web-studio`},[N.value?(t(),x(`p`,{key:0,role:`alert`},u(D.text.overlayFailed),1)):(t(),y(T,{key:1,base:d(`../demo/studio/`),onAttach:R},null,8,[`base`])),v(`div`,{class:`web-studio__tools`},[v(`span`,null,u(D.text.studioHint),1),w(m,{disabled:!M.value,onClick:_[2]||=e=>d(I)?.postMessage({type:`test`})},{icon:c(()=>[w(i)]),default:c(()=>[e(u(D.text.preview),1)]),_:1},8,[`disabled`]),w(m,{variant:`primary`,disabled:!F.value||D.disabled,onClick:z},{default:c(()=>[e(u(D.text.applyStyle),1)]),_:1},8,[`disabled`])])])]),_:1})):b(``,!0)],64))}};export{D as default};