import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
export const here=path.dirname(fileURLToPath(import.meta.url));
export const base=here;
export const pub=path.join(here,"public");
export const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
function paths(dir,rel=""){
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
  assert(!e.isSymbolicLink(),"symlink prohibited");
  const n=rel?rel+"/"+e.name:e.name;
  if(e.isDirectory())return paths(path.join(dir,e.name),n);
  assert(e.isFile(),"unexpected type");return [n];
 });
}
function check(root,rel,row){
 assert(typeof rel==="string"&&/^[A-Za-z0-9_.+@%\[\]/-]+$/.test(rel)&&rel.split("/").every(x=>x&&x!=="."&&x!==".."));
 const p=path.resolve(root,rel);assert(p.startsWith(path.resolve(root)+path.sep));
 assert(fs.realpathSync(p).startsWith(fs.realpathSync(root)+path.sep));
 assert(fs.lstatSync(p).isFile());
 const b=fs.readFileSync(p);
 if(row.bytes!==undefined)assert.equal(b.length,row.bytes,"size: "+rel);
 assert.equal(sha(b),row.sha256,"hash: "+rel);
}
export function verifyCandidate(){
 const m=JSON.parse(fs.readFileSync(path.join(here,"MANIFEST.json"),"utf8"));
 assert.equal(m.checkpoint,"R90_PORTABLE_STAGE");assert.equal(m.productionApproved,false);
 assert.equal(m.providerNativeAssetsApproved,false);assert.match(m.revision,/^r90-[a-f0-9]{40}$/);
 const compiled=path.join(here,"compiled-v2");
 assert.deepEqual(paths(compiled).sort(),m.files.map(x=>x.path).sort());
 assert.deepEqual(paths(pub).sort(),[...m.assets.map(x=>"assets/"+x.name),...m.media.map(x=>x.path)].sort());
 for(const row of m.files)check(compiled,row.path,row);
 for(const row of m.assets)check(pub,"assets/"+row.name,row);
 for(const row of m.media)check(pub,row.path,row);
 for(const row of m.controls)check(here,row.path,row);
 assert.equal(m.assets.filter(x=>/^index-[A-Za-z0-9_-]+\.js$/.test(x.name)).length,1);
 assert(m.assets.some(x=>x.name===m.entry));
 const cfg=JSON.parse(fs.readFileSync(path.join(here,"wrangler.staging.example.json"),"utf8"));
 assert.equal(cfg.compatibility_date,m.requiredCompatibility);
 assert.deepEqual(cfg.compatibility_flags,["nodejs_compat"]);
 assert.equal(cfg.vars.STAGING_REVISION,m.revision);
 assert.equal(cfg.assets.run_worker_first,true);
 assert.equal(cfg.main,"ingress-single.mjs");assert.equal(cfg.assets.binding,"ASSETS");
 assert(!cfg.routes&&!cfg.route&&!cfg.services&&!cfg.kv_namespaces);
 return m;
}
