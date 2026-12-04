import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {here,pub,sha,verifyCandidate} from "./verify-candidate.mjs";
const {Miniflare}=await import(pathToFileURL(path.resolve(process.env.R90_RUNTIME,"node_modules/miniflare/dist/src/index.js")).href);
const m=verifyCandidate(),stage="https://vonix-affiliate-qa-r90.test-account.workers.dev";
const report={checkpoint:"R90_NATIVE_STAGING_ACCEPTANCE",sourceCommit:m.sourceCommit,sourceTree:m.sourceTree,manifestSha256:sha(fs.readFileSync(path.join(here,"MANIFEST.json"))),runtime:"5.20261129.0-beta",compatibilityDate:m.requiredCompatibility,rows:[],outboundAttempts:0,productionApproved:false,deployExecuted:false,authenticatedJourneyVerified:false};
const moduleNames=["ingress-single.mjs","origin.mjs","privacy-worker.mjs","asset-pins.mjs","media-pins.mjs",...m.files.map(x=>"compiled-v2/"+x.path)];
const modules=Object.fromEntries(moduleNames.map(n=>[n,{type:"esm",contents:fs.readFileSync(path.join(here,n),"utf8")}]));
const deny=async()=>{report.outboundAttempts++;return new Response("Outbound disabled",{status:503})};
const mf=new Miniflare({host:"127.0.0.1",port:0,cf:false,telemetry:{enabled:false},enableDevRegistry:false,workers:[{config:{name:"vonix-affiliate-qa-r90",compatibilityDate:m.requiredCompatibility,compatibilityFlags:["nodejs_compat"],manifest:{mainModule:"ingress-single.mjs",modulesRoot:here,modules},env:{STAGING_INGRESS:{type:"text",value:stage},STAGING_REVISION:{type:"text",value:m.revision},ASSETS:{type:"assets"}},assets:{directory:pub,hasUserWorker:true,runWorkerFirst:true}},dev:{rootPath:here,outboundService:{type:"fetcher",handler:deny},unsafeRegisterWorker:false}}]});
const call=(route,init={})=>mf.dispatchFetch(stage+route,{redirect:"manual",...init});
async function check(name,fn){try{await fn();report.rows.push({name,ok:true})}catch(e){report.rows.push({name,ok:false,error:String(e.message).slice(0,180)})}}
try{
 await mf.ready;
 for(const route of ["/seja-afiliada","/consultar-candidatura","/acompanhar-inscricao","/acesso-equipe-afiliadas","/admin/afiliadas"]){
  for(const method of ["GET","HEAD"])await check(method+" "+route,async()=>{
   const r=await call(route,{method}),body=await r.text();
   assert.equal(r.headers.get("referrer-policy"),"no-referrer");assert.match(r.headers.get("cache-control")??"",/private.*no-store/);assert.match(r.headers.get("x-robots-tag")??"",/noindex/);assert.equal(r.headers.get("set-cookie"),null);
   if(r.status===200){assert.equal(r.headers.get("x-vonix-affiliate-release"),m.serverReleaseMarker);if(method==="GET"){assert(body.includes(m.entry));assert(!/\/__l5e\/|~flock\.js|~api\/analytics/.test(body));}else assert.equal(body,"");}
   else {assert.equal(route,"/admin/afiliadas");assert([302,303,307,308].includes(r.status));assert.equal(r.headers.get("location"),"/acesso-equipe-afiliadas")}
  });
 }
 for(const a of m.assets)await check("asset "+a.name,async()=>{const r=await call("/assets/"+a.name),b=Buffer.from(await r.arrayBuffer());assert.equal(r.status,200);assert.equal(b.length,a.bytes);assert.equal(sha(b),a.sha256)});
 for(const [name,route,init,status] of [["post","/seja-afiliada",{method:"POST",body:"fixture"},405],["cookie","/consultar-candidatura",{headers:{cookie:"fixture=1"}},400],["auth","/acesso-equipe-afiliadas",{headers:{authorization:"Bearer fixture"}},400],["query","/consultar-candidatura?fixture=1",{},400],["range","/seja-afiliada",{headers:{range:"bytes=0-50"}},400],["store","/",{},404],["checkout","/checkout",{},404],["unknown asset","/assets/unknown.js",{},404],["unknown media","/images/not-on-manifest.webp",{},404],["unapproved video","/depoimentos/not-approved.mp4",{},404]])await check(name,async()=>{const r=await call(route,init);await r.arrayBuffer();assert.equal(r.status,status)});
 for(const a of m.media.filter(x=>x.path==="affiliate-creators-share.png"||x.path==="favicon.ico"||x.path==="images/banner/botox-vonix.webp"))await check("media "+a.path,async()=>{const r=await call("/"+a.path),b=Buffer.from(await r.arrayBuffer());assert.equal(r.status,200);assert.equal(sha(b),a.sha256)});
 report.ok=report.rows.every(x=>x.ok)&&report.outboundAttempts===0;
}catch(e){report.ok=false;report.error=String(e.message).slice(0,300)}finally{await mf.dispose()}
report.passed=report.rows.filter(x=>x.ok).length;report.total=report.rows.length;
fs.writeFileSync(path.join(here,"NATIVE-RECEIPT.json"),JSON.stringify(report,null,2));
console.log(JSON.stringify({passed:report.passed,total:report.total,outboundAttempts:report.outboundAttempts,failed:report.rows.filter(x=>!x.ok),ok:report.ok,error:report.error}));
if(!report.ok)process.exitCode=1;
