// Independent anonymous staging ingress. No live origin or global fetch.
// R21 is the independently certified native HTMLRewriter implementation.
import edge from "./privacy-worker.mjs";
import {media} from "./media-pins.mjs";
import origin from "./origin.mjs";
import {entry,files} from "./asset-pins.mjs";
const canonical="https://vonixhair.com";
const documents=new Set(["/seja-afiliada","/consultar-candidatura","/acompanhar-inscricao","/acesso-equipe-afiliadas","/admin/afiliadas"]);
const worker="/api/internal/affiliate-mail-worker";
const validPreview=/^id-preview-[1-9][0-9]*--203d2f84-1058-4ca4-acc3-41a4a5d4e2b5\.lovable\.app$/;
const stageHost=/^vonix-affiliate-qa-r90\.[a-z0-9-]{1,63}\.workers\.dev$/;
const asset=/^\/assets\/[A-Za-z0-9_][A-Za-z0-9_.-]*\.(?:js|css|woff2|webp)$/;
const publicMedia=/^\/(?:images|depoimentos|fonts)\/[A-Za-z0-9_/-][A-Za-z0-9_.@%/-]*\.(?:png|jpg|jpeg|webp|svg|mp4|woff2)$/i;
const revision="r90-d7d31cf55946a6abd67f8327b1fefc2709d20b40";
const normalize=p=>decodeURIComponent(p).replace(/\/+$/,"").toLowerCase();
function safeOrigin(value,pattern){
 if(typeof value!=="string")throw Error("unconfigured");
 const u=new URL(value);
 if(u.protocol!=="https:"||u.origin!==value||!pattern.test(u.hostname))throw Error("invalid origin");
 return u.origin;
}
function deny(status,method){
 return new Response(method==="HEAD"?null:"Homologação indisponível.",{status,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"private, no-store, max-age=0","referrer-policy":"no-referrer","x-robots-tag":"noindex, nofollow, noarchive"}});
}
async function bounded(response,max){
 if(!response.body)return new Uint8Array();
 const reader=response.body.getReader(),chunks=[];let n=0;
 try{for(;;){const x=await reader.read();if(x.done)break;n+=x.value.byteLength;if(n>max){await reader.cancel();throw Error("response exceeds bound")}chunks.push(x.value);}}
 finally{reader.releaseLock()}
 const all=new Uint8Array(n);let offset=0;for(const x of chunks){all.set(x,offset);offset+=x.byteLength}return all;
}
const assetName=p=>asset.test(p)?p.slice(8):null;
function typeOK(name,value){
 const mime=(value??"").split(";")[0].trim().toLowerCase();
 return name.endsWith(".js")?["text/javascript","application/javascript"].includes(mime):name.endsWith(".css")?mime==="text/css":name.endsWith(".woff2")?["font/woff2","application/font-woff2","application/octet-stream"].includes(mime):mime==="image/webp";
}
const cleanByteHeaders=h=>{for(const k of ["content-length","content-encoding","etag","last-modified","accept-ranges","content-md5","digest","content-digest","repr-digest"])h.delete(k);};
async function verifyDocument(response,method){
 const bytes=await bounded(response,2*1024*1024);
 let count=0,invalid=false;
 const probe=new HTMLRewriter().on("script[src]",{element(e){const name=assetName(e.getAttribute("src")??"");if(!name||!Object.hasOwn(files,name)||!name.endsWith(".js"))invalid=true;if(name===entry)count++;}}).transform(new Response(bytes,{headers:{"content-type":"text/html; charset=utf-8"}}));
 await bounded(probe,2*1024*1024);
 if(invalid||count!==1)return deny(502,method);
 const h=new Headers(response.headers);cleanByteHeaders(h);
 return new Response(bytes,{status:response.status,headers:h});
}
export function createBridge(transport){
 return {async fetch(request,env){
  try{
   const ingress=safeOrigin(env.STAGING_INGRESS,stageHost),upstream=canonical;
   const u=new URL(request.url);
   if(env.STAGING_REVISION!==revision)return deny(503,request.method);
   if(u.origin!==ingress)return deny(421,request.method);
   if(!["GET","HEAD"].includes(request.method))return deny(405,request.method);
   // No actual user credentials or private query strings may be relayed.
   if(u.search||request.headers.has("cookie")||request.headers.has("authorization")||request.headers.has("proxy-authorization")||request.body!==null)return deny(400,request.method);
   for(const key of ["range","if-range","if-match","if-none-match","if-modified-since","if-unmodified-since"])
    if(request.headers.has(key))return deny(400,request.method);
   const p=normalize(u.pathname),name=assetName(u.pathname);
   if(name&&!Object.hasOwn(files,name))return deny(404,request.method);
   const mediaName=u.pathname.slice(1);
   const mediaPin=Object.hasOwn(media,mediaName)?media[mediaName]:null;
   if(!documents.has(p)&&p!==worker&&!name&&!mediaPin)return deny(404,request.method);
   if(p.includes("..")||p.includes("\\")||p.includes("\0"))return deny(400,request.method);
   if(!documents.has(p)&&p!==worker&&!asset.test(u.pathname)&&!publicMedia.test(u.pathname)&&!/^\/(?:favicon\.ico|favicon\.svg|affiliate-creators-share\.png|apple-touch-icon\.png)$/.test(u.pathname))return deny(404,request.method);
   const forward=async incoming=>{
    const source=new URL(incoming.url);
    if(source.origin!==canonical||source.search)throw Error("invalid internal origin");
    const dest=new URL(upstream);dest.pathname=source.pathname;
    const headers=new Headers();headers.set("accept",asset.test(source.pathname)?"*/*":"text/html,application/xhtml+xml,*/*;q=0.5");
    const r=await transport(new Request(dest,{method:incoming.method,headers,redirect:"manual"}));
    if(r.status>=300&&r.status<400){
     // Do not follow or expose preview login links, tokens or external redirects.
     const location=r.headers.get("location");if(!location)return deny(502,incoming.method);
     const target=new URL(location,upstream);
     if(target.origin!==upstream||target.search||target.hash||!documents.has(normalize(target.pathname)))return deny(502,incoming.method);
     return new Response(null,{status:r.status,headers:{location:target.pathname}});
    }
    if(r.status>=400){await bounded(r,2*1024*1024);return deny(r.status,incoming.method);}
    const h=new Headers(r.headers);
    for(const k of ["set-cookie","set-cookie2","www-authenticate","proxy-authenticate","location","refresh","content-location","report-to","nel","reporting-endpoints","content-security-policy-report-only","alt-svc","server-timing","link"])h.delete(k);
    if(name){
     if(r.status!==200||!typeOK(name,h.get("content-type"))){await bounded(r,2*1024*1024);return deny(502,incoming.method);}
     if(incoming.method==="HEAD"){cleanByteHeaders(h);return new Response(null,{status:200,headers:h});}
     const pin=files[name],data=await bounded(r,pin.bytes);
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),x=>x.toString(16).padStart(2,"0")).join("");
     if(data.byteLength!==pin.bytes||hash!==pin.sha256)return deny(502,incoming.method);
     cleanByteHeaders(h);return new Response(data,{status:200,headers:h});
    }
    if(mediaPin){
     const mime=(h.get("content-type")??"").split(";")[0].trim().toLowerCase();
     const ext=mediaName.split(".").at(-1).toLowerCase();
     const types={png:["image/png"],jpg:["image/jpeg"],jpeg:["image/jpeg"],webp:["image/webp"],svg:["image/svg+xml"],woff2:["font/woff2","application/font-woff2","application/octet-stream"],ico:["image/x-icon","image/vnd.microsoft.icon"]};
     if(r.status!==200||!types[ext]?.includes(mime))return deny(502,incoming.method);
     if(incoming.method==="HEAD"){cleanByteHeaders(h);return new Response(null,{status:200,headers:h});}
     const data=await bounded(r,mediaPin.bytes);
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),x=>x.toString(16).padStart(2,"0")).join("");
     if(data.byteLength!==mediaPin.bytes||hash!==mediaPin.sha256)return deny(502,incoming.method);
     cleanByteHeaders(h);return new Response(data,{status:200,headers:h});
    }
    return new Response(incoming.method==="HEAD"?null:r.body,{status:r.status,headers:h});
   };
   const internal=new URL(canonical);internal.pathname=u.pathname;
   let response=await edge.fetch(new Request(internal,{method:request.method}),{UPSTREAM:{fetch:forward}});
   if(documents.has(p)&&request.method==="GET"&&response.status===200)response=await verifyDocument(response,request.method);
   const h=new Headers(response.headers);
   h.set("cache-control","private, no-store, max-age=0");h.set("referrer-policy","no-referrer");h.set("x-robots-tag","noindex, nofollow, noarchive");h.set("x-content-type-options","nosniff");
   h.delete("set-cookie");h.delete("set-cookie2");
   if(documents.has(p))h.append("content-security-policy","default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'self'");
   return new Response(request.method==="HEAD"?null:response.body,{status:response.status,headers:h});
  }catch{return deny(502,request.method)}
 }};
}
export default {fetch(request,env,ctx){if(!env.ASSETS)return deny(503,request.method);return createBridge(r=>origin.fetch(r,{ASSETS:env.ASSETS},ctx)).fetch(request,env)}};
