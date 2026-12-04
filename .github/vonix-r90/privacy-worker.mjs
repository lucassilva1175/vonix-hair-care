// R21 staging candidate. No live origin, zone, route or deployment configuration.
// UPSTREAM must be an explicitly bound staging service. Never fall back to global fetch.
const origin="https://vonixhair.com";
const docs=new Set(["/seja-afiliada","/consultar-candidatura","/acompanhar-inscricao","/acesso-equipe-afiliadas","/admin/afiliadas"]);
const worker="/api/internal/affiliate-mail-worker";
function scope(url){
 const u=new URL(url);if(u.origin!==origin)return null;
 let p;try{p=decodeURIComponent(u.pathname).replace(/\/+$/,"").toLowerCase()}catch{return null}
 return docs.has(p)?{kind:"document",private:p!=="/seja-afiliada"}:p===worker?{kind:"worker",private:true}:null;
}
function knownTelemetry(src){
 if(!src)return false;
 try{const u=new URL(src,origin),p=decodeURIComponent(u.pathname);
 return (u.origin===origin&&/^\/(?:__l5e(?:\/|$)|~flock\.js$|~api\/analytics(?:\/|$))/i.test(p))||["www.googletagmanager.com","googletagmanager.com","connect.facebook.net","www.clarity.ms","clarity.ms"].includes(u.hostname);
 }catch{return false}
}
function failure(method,status=502){
 return new Response(method==="HEAD"?null:"Serviço temporariamente indisponível.",{status,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"private, no-store, max-age=0","referrer-policy":"no-referrer","x-robots-tag":"noindex, nofollow, noarchive"}});
}
export default {
 async fetch(request,env){
  if(new URL(request.url).origin!==origin)return failure(request.method,421);
  if(!env.UPSTREAM||typeof env.UPSTREAM.fetch!=="function")return failure(request.method);
  const target=scope(request.url);
  try{
   if(!target||!["GET","HEAD"].includes(request.method))return env.UPSTREAM.fetch(request);
   const incoming=new Headers(request.headers);
   // No stale 304 or byte-range document response can bypass the sanitizing parser.
   if(target.kind==="document")for(const k of ["if-none-match","if-modified-since","if-match","if-unmodified-since","if-range","range"])incoming.delete(k);
   const forwarded=new Request(request,{headers:incoming,redirect:"manual"});
   const response=await env.UPSTREAM.fetch(forwarded);
   const html=/^text\/html(?:;|$)/i.test(response.headers.get("content-type")??"");
   if(target.kind==="document"&&(response.status===206||response.status===304))return failure(request.method);
   if(target.kind==="document"&&response.status===200&&!html)return failure(request.method);
   const rewrite=target.kind==="document"&&request.method==="GET"&&html&&response.body!==null;
   const h=new Headers(response.headers);
   h.set("Referrer-Policy","no-referrer");
   h.set("Cache-Control","private, no-store, max-age=0");
   if(target.private)h.set("X-Robots-Tag","noindex, nofollow, noarchive");
   for(const k of ["cdn-cache-control","cloudflare-cdn-cache-control","surrogate-control"])h.delete(k);
   if(target.kind==="document"){
    // Link response headers can trigger a preload before the document parser.
    // Deliberately omit them only on these routes. Legitimate HTML link elements remain.
    h.delete("link");
    for(const k of ["etag","last-modified","accept-ranges"])h.delete(k);
   }
   if(rewrite)for(const k of ["content-length","content-encoding","content-md5","digest","content-digest","repr-digest"])h.delete(k);
   const clean=new Response(request.method==="HEAD"?null:response.body,{status:response.status,statusText:response.statusText,headers:h});
   if(!rewrite)return clean;
   return new HTMLRewriter()
    .on("script[src]",{element(e){if(knownTelemetry(e.getAttribute("src")))e.remove()}})
    .on("link[href]",{element(e){const rel=(e.getAttribute("rel")??"").toLowerCase().split(/\s+/);if(rel.some(x=>["preload","modulepreload","prefetch","preconnect","dns-prefetch"].includes(x))&&knownTelemetry(e.getAttribute("href")))e.remove()}})
    .transform(clean);
  }catch{return failure(request.method)}
 }
};
