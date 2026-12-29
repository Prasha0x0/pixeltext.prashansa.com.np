import http from "node:http";
import {readFile} from "node:fs/promises";
import {readFileSync} from "node:fs";
import path from "node:path";

const mime = {".css":"text/css",".html":"text/html",".js":"text/javascript",".json":"application/json",
  ".pdf":"application/pdf",".png":"image/png",".svg":"image/svg+xml",".ttf":"font/ttf",
  ".txt":"text/plain",".wasm":"application/wasm",".webmanifest":"application/manifest+json",
  ".webp":"image/webp",".woff2":"font/woff2",".xml":"application/xml"};
export const csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
export function serve(root="dist") {
  const rules=[];
  try {
    for (const line of readFileSync(path.join(root,"_headers"),"utf8").split(/\r?\n/)) {
      if (line.startsWith("/")) rules.push({route:line,headers:[]});
      else if(line.trim()) rules.at(-1).headers.push(line.trim());
    }
  } catch(error) {if (error.code!=="ENOENT") throw error;}
  return http.createServer(async (req,res) => {
    try {
      const {pathname}=new URL(req.url,"http://localhost");
      const route=decodeURIComponent(pathname);
      let filename=path.resolve(root,"."+route+(route.endsWith("/")?"index.html":""));
      if (!filename.startsWith(path.resolve(root)+path.sep)) throw Error();
      let status=200,body;
      try {body=await readFile(filename);} catch {
        filename=path.join(root,"404.html");status=404;body=await readFile(filename);
      }
      const headers=new Headers();
      for (const rule of rules) {
        if (!(rule.route===route || (rule.route.endsWith("*") && route.startsWith(rule.route.slice(0,-1))))) continue;
        for(const line of rule.headers) {
          const at=line.indexOf(":");
          if(line.startsWith("! ")) headers.delete(line.slice(2));
          else headers.set(line.slice(0,at),line.slice(at+1).trim());
        }
      }
      if (!rules.length) headers.set("Content-Security-Policy",csp);
      headers.set("Content-Type",mime[path.extname(filename)]??"application/octet-stream");
      res.writeHead(status,Object.fromEntries(headers));res.end(body);
    } catch {res.writeHead(404);res.end();}
  });
}
if (import.meta.main) serve().listen(4173,"127.0.0.1",()=>console.log("http://127.0.0.1:4173"));
