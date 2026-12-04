import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import crypto from "node:crypto";
const [stage,mode,out]=process.argv.slice(2).map((x,i)=>i===1?x:path.resolve(x));
const read=n=>JSON.parse(fs.readFileSync(path.join(stage,n),"utf8"));
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
const m=read("MANIFEST.json");
assert.equal(m.sourceCommit,"d7d31cf55946a6abd67f8327b1fefc2709d20b40");
assert.equal(m.sourceTree,"966ebf2a7b4e490f7da09a8a781da1e2cbd78dc9");
assert.equal(m.productionApproved,false);assert.equal(m.deployExecuted,false);
const cfg=read("wrangler.staging.example.json");
assert.deepEqual(Object.keys(cfg).sort(),["name","main","compatibility_date","workers_dev","preview_urls","assets","vars","compatibility_flags"].sort());
assert.equal(cfg.name,"vonix-affiliate-qa-r90");assert.equal(cfg.main,"ingress-single.mjs");
assert.equal(cfg.workers_dev,true);assert.equal(cfg.preview_urls,false);
assert.deepEqual(cfg.assets,{directory:"./public",binding:"ASSETS",run_worker_first:true});
assert.deepEqual(cfg.compatibility_flags,["nodejs_compat"]);
assert.equal(cfg.compatibility_date,m.requiredCompatibility);
assert.deepEqual(cfg.vars,{STAGING_REVISION:m.revision,STAGING_INGRESS:"https://vonix-affiliate-qa-r90.test-account.workers.dev"});
assert(!process.env.CLOUDFLARE_API_TOKEN&&!process.env.CLOUDFLARE_ACCOUNT_ID&&!process.env.CLOUDFLARE_API_KEY);
if(mode==="prepare"){
 // Offline-only config: disable even the example workers.dev publication target.
 const safe={...cfg,workers_dev:false,preview_urls:false,send_metrics:false};
 fs.writeFileSync(path.join(stage,"wrangler.r91.dry-run.json"),JSON.stringify(safe,null,2),{flag:"wx"});
 console.log("R91_OFFLINE_CONFIG_READY");
}else if(mode==="receipt"){
 const dry=read("wrangler.r91.dry-run.json");assert.deepEqual(dry,{...cfg,workers_dev:false,preview_urls:false,send_metrics:false});
 const native=read("NATIVE-RECEIPT.json");assert.equal(native.ok,true);assert.equal(native.outboundAttempts,0);
 assert.equal(native.manifestSha256,sha(fs.readFileSync(path.join(stage,"MANIFEST.json"))));
 const list=(base,rel="")=>fs.readdirSync(path.join(base,rel),{withFileTypes:true}).flatMap(e=>{
  const n=rel?rel+"/"+e.name:e.name;assert(!e.isSymbolicLink());
  if(e.isDirectory())return list(base,n);assert(e.isFile());return [n];
 }).sort();
 const bundle=list(out).map(n=>{const x=fs.readFileSync(path.join(out,n));return {name:n,bytes:x.length,sha256:sha(x)}});
 assert(bundle.length>0&&bundle.some(x=>/\.(?:js|mjs)$/.test(x.name)&&x.bytes>1000));
 const result={checkpoint:"R91_WRANGLER_OFFLINE_PACKAGE_VERIFIED",sourceCommit:m.sourceCommit,sourceTree:m.sourceTree,manifestSha256:native.manifestSha256,nativeChecks:native.passed,outboundAttempts:native.outboundAttempts,wranglerVersion:"4.171.0",bundle,assetCount:m.assets.length,mediaCount:m.media.length,configSha256:sha(fs.readFileSync(path.join(stage,"wrangler.r91.dry-run.json"))),workersDev:false,previewUrls:false,deployExecuted:false,productionApproved:false,actualHostingVerified:false};
 fs.writeFileSync(path.join(stage,"R91-PACKAGE-RECEIPT.json"),JSON.stringify(result,null,2),{flag:"wx"});
 console.log(JSON.stringify({bundleFiles:bundle.length,bytes:bundle.reduce((a,x)=>a+x.bytes,0),nativeChecks:native.passed,deployExecuted:false}));
}else throw Error("unsupported mode");
