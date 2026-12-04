import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
const [source,stage,controls]=process.argv.slice(2).map(p=>path.resolve(p));
const commit="d7d31cf55946a6abd67f8327b1fefc2709d20b40",tree="966ebf2a7b4e490f7da09a8a781da1e2cbd78dc9";
const git=(...a)=>execFileSync("git",a,{cwd:source,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),commit);assert.equal(git("rev-parse","HEAD^{tree}"),tree);
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
const files=(root,rel="")=>fs.readdirSync(path.join(root,rel),{withFileTypes:true}).flatMap(e=>{
 assert(!e.isSymbolicLink());const n=rel?rel+"/"+e.name:e.name;
 if(e.isDirectory())return files(root,n);assert(e.isFile());return [n];
}).sort();
const safe=n=>/^[A-Za-z0-9_.+@%\[\]/-]+$/.test(n)&&n.split("/").every(s=>s&&s!=="."&&s!=="..");
const row=(root,n)=>{assert(safe(n));const f=path.join(root,n);assert(fs.lstatSync(f).isFile());const bytes=fs.readFileSync(f);return {bytes:bytes.length,sha256:sha(bytes)}};
const copy=(from,to)=>{fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL)};
fs.mkdirSync(stage);
const server=path.join(source,".output/server"),pub=path.join(source,".output/public"),staticRoot=path.join(source,"public");
const serverNames=files(server);
assert(serverNames.every(n=>n.endsWith(".mjs")||n==="wrangler.json"),"unexpected compiled server file");
const serverFiles=serverNames.filter(n=>n.endsWith(".mjs")).map(n=>({path:n,...row(server,n)}));
assert(serverFiles.some(n=>n.path==="index.mjs"));
for(const n of serverFiles)copy(path.join(server,n.path),path.join(stage,"compiled-v2",n.path));
const assets=files(path.join(pub,"assets")).map(n=>{assert(/^[A-Za-z0-9_][A-Za-z0-9_.-]*\.(js|css|woff2|webp)$/.test(n));return {name:n,...row(path.join(pub,"assets"),n)}});
const entries=assets.filter(x=>/^index-[A-Za-z0-9_-]+\.js$/.test(x.name));assert.equal(entries.length,1);
for(const n of assets)copy(path.join(pub,"assets",n.name),path.join(stage,"public/assets",n.name));
const prior=JSON.parse(fs.readFileSync(path.join(controls,"media-reference.json"),"utf8"));
assert.equal(prior.length,1432);const media=[],omitted=[];
for(const m of prior){
 assert(safe(m.path));const src=path.join(staticRoot,m.path);
 if(!fs.existsSync(src)){omitted.push({path:m.path,reason:"missing"});continue}
 const a=row(staticRoot,m.path);
 if(a.sha256!==m.sha256||a.bytes!==m.bytes){omitted.push({path:m.path,reason:"changed"});continue}
 copy(src,path.join(stage,"public",m.path));media.push(m);
}
const marker=fs.readFileSync(path.join(source,"src/lib/affiliate-release-id.server.ts"),"utf8").match(/"(r77-[a-f0-9]{64})"/)?.[1];assert(marker);
const pins=arr=>Object.fromEntries(arr.map(({name,path,...v})=>[name??path,v]));
fs.writeFileSync(path.join(stage,"asset-pins.mjs"),"export const entry="+JSON.stringify(entries[0].name)+";\nexport const files=Object.freeze("+JSON.stringify(pins(assets))+");\n");
fs.writeFileSync(path.join(stage,"media-pins.mjs"),"export const media=Object.freeze("+JSON.stringify(pins(media))+");\n");
for(const n of ["origin.mjs","privacy-worker.mjs","ingress-single.mjs","verify-candidate.mjs","wrangler.staging.example.json","accept-native.mjs"])copy(path.join(controls,n),path.join(stage,n));
const controlFiles=["origin.mjs","privacy-worker.mjs","ingress-single.mjs","verify-candidate.mjs","wrangler.staging.example.json","accept-native.mjs","asset-pins.mjs","media-pins.mjs"].map(n=>({path:n,...row(stage,n)}));
const m={checkpoint:"R90_PORTABLE_STAGE",revision:"r90-"+commit,sourceCommit:commit,sourceTree:tree,requiredCompatibility:"2026-11-30",serverReleaseMarker:marker,entry:entries[0].name,assets,files:serverFiles,media,omittedMedia:omitted,controls:controlFiles,providerNativeAssetsApproved:false,productionApproved:false,deployExecuted:false};
fs.writeFileSync(path.join(stage,"MANIFEST.json"),JSON.stringify(m,null,2));
console.log(JSON.stringify({sourceCommit:commit,entry:m.entry,serverFiles:serverFiles.length,assets:assets.length,media:media.length,omitted:omitted.length}));
