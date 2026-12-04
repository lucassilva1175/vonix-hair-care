import app from "./compiled-v2/index.mjs";
const docs=new Set(["/seja-afiliada","/consultar-candidatura","/acompanhar-inscricao","/acesso-equipe-afiliadas","/admin/afiliadas"]);
export default {async fetch(request,env,ctx){
 const u=new URL(request.url);
 if(u.origin!=="https://vonixhair.com"||u.search||!["GET","HEAD"].includes(request.method)||request.headers.has("cookie")||request.headers.has("authorization"))return new Response(null,{status:403});
 let p;try{p=decodeURIComponent(u.pathname).replace(/\/+$/,"").toLowerCase()}catch{return new Response(null,{status:400})}
 if(docs.has(p)||p==="/api/internal/affiliate-mail-worker")return app.fetch(request,{},ctx);
 if(!env.ASSETS)return new Response(null,{status:503});
 return env.ASSETS.fetch(request);
}};
