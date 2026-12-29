import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { graphicsFlags } from "./preview.mjs";

const root = new URL("../../", import.meta.url);
const path = name => fileURLToPath(new URL(name, root));
const bundle = await build({
  entryPoints: [path("site/src/scene/scene.ts")],
  bundle: true, format: "esm", write: false, minify: true
});

// Exercise the same OffscreenCanvas rendering path as the live player. A
// synchronous pixel read includes software rasterization in each sample.
const measureWorker = `
  import {createScene} from '/scene.js';
  self.onmessage=async({data:canvas})=>{
    try {
      const [reading,image,font]=await Promise.all([
        fetch('/menu.json').then(r=>r.json()),
        fetch('/menu.png').then(r=>r.blob()).then(b=>createImageBitmap(b)),
        new FontFace('Tiro','url(/type.ttf)').load()
      ]);
      self.fonts.add(font);
      const startSetup=performance.now();
      const scene=createScene(canvas,{...reading,image,quality:'low'});
      const setup=performance.now()-startSetup;
      const gl=canvas.getContext('webgl2');
      const buffer=[gl.drawingBufferWidth,gl.drawingBufferHeight];
      const sample=new Uint8Array(4),frames=[];
      const warmup=Array.from({length:64},(_,i)=>i*21/64);
      let startMax=0,startSlowest=0;
      for(let i=0;i<warmup.length+64;i++){
        await new Promise(requestAnimationFrame);
        const start=performance.now();
        const seconds=i<warmup.length?warmup[i]:(i-warmup.length)*21/64;
        scene.seek(seconds);
        const submitted=performance.now();
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,sample);
        const ms=performance.now()-start;
        if(i>=warmup.length)frames.push({seconds,ms,submit_ms:submitted-start});
        else if(ms>startMax){startMax=ms;startSlowest=seconds;}
      }
      scene.dispose();image.close();
      self.postMessage({buffer,setup,startMax,startSlowest,frames:frames.sort((a,b)=>a.ms-b.ms)});
    } catch(error){self.postMessage({error:String(error)});}
  };`;
const routes = new Map([
  ["/", ["text/html", '<!doctype html><meta charset=utf-8><link rel=stylesheet href=/frame.css><canvas aria-label="Words lifting from the bilingual menu"></canvas>']],
  ["/frame.css", ["text/css", '@font-face{font-family:Tiro;src:url(/type.ttf)}*{margin:0}canvas{display:block;width:100vw;height:100vh}']],
  ["/measure.js", ["text/javascript",measureWorker]],
  ["/scene.js", ["text/javascript", bundle.outputFiles[0].contents]],
  ["/type.ttf", ["font/ttf", await readFile(path("data/fonts/TiroDevanagariMarathi-Regular.ttf"))]],
  ["/menu.png", ["image/png", await readFile(path("data/demo/menu.png"))]],
  ["/menu.json", ["application/json", await readFile(path("results/menu.json"))]],
  ["/favicon.ico", ["image/x-icon", ""]]
]);
const server = createServer((req,res) => {
  const item = routes.get(req.url);
  if (!item) { res.writeHead(404).end(); return; }
  res.writeHead(200, {"Content-Type":item[0], "Content-Security-Policy":"default-src 'self'; object-src 'none'"}).end(item[1]);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({executablePath:chromium.executablePath(),args:graphicsFlags});
  const errors = [];
  async function openScene(width,height,quality) {
    const page = await browser.newPage({viewport:{width,height}});
    page.on("console", msg=>{if (msg.type()==="error") errors.push(msg.text());});
    page.on("pageerror", err=>errors.push(err.message));
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.evaluate(async quality => {
      const {createScene} = await import("/scene.js");
      await document.fonts.load('32px Tiro');
      const image = new Image();
      image.src = "/menu.png";
      await image.decode();
      const data = {...await (await fetch("/menu.json")).json(),image};
      window.frame = createScene(document.querySelector("canvas"),{...data,quality});
    },quality);
    return page;
  }
  const page = await openScene(1200,675,"high");
  const poster = await page.screenshot({type:"jpeg", quality:94,path:process.argv.slice(2).find(arg=>arg!=="--record") ?? path("figures/reading-light.jpg")});
  await page.evaluate(()=>{window.frame.seek(7); window.frame.seek(0);});
  assert.ok((await page.screenshot({type:"jpeg",quality:94})).equals(poster),"Seeking back must repeat the opening frame");
  for (const size of [{width:800,height:600},{width:360,height:640},{width:320,height:640}]) {
    await page.setViewportSize(size);
    await page.evaluate(()=>window.frame.resize(innerWidth,innerHeight));
    await page.screenshot();
  }
  await page.evaluate(()=>window.frame.dispose());
  await page.close();
  await browser.close();
  browser=await chromium.launch({executablePath:chromium.executablePath(),args:graphicsFlags});
  const measurement = await browser.newPage({viewport:{width:960,height:540}});
  await measurement.goto("http://127.0.0.1:"+server.address().port);
  const {buffer,setup,startMax,startSlowest,frames:times}=await measurement.evaluate(()=>new Promise((resolve,reject)=>{
    const canvas=document.querySelector('canvas');
    canvas.width=960;canvas.height=540;
    const worker=new Worker('/measure.js',{type:'module'});
    worker.onerror=error=>{worker.terminate();reject(Error(error.message));};
    worker.onmessage=({data})=>{
      worker.terminate();
      if(data.error)reject(Error(data.error));else resolve(data);
    };
    const surface=canvas.transferControlToOffscreen();
    worker.postMessage(surface,[surface]);
  }));
  assert.deepEqual(errors,[]);
  const middle = times.length / 2;
  const median = (times[Math.ceil(middle) - 1].ms + times[Math.floor(middle)].ms) / 2;
  const measurementRecord={
    renderer:"Chromium SwiftShader",quality:"low",viewport:[960,540],render_buffer:buffer,
    method:"Drawing-thread wall time for seek and synchronous one-pixel readback across the full film, after warming all chapters.",
    setup_ms:setup,warmup_max_ms:startMax,warmup_slowest_second:startSlowest,samples:times.length,median_ms:median,p95_ms:times[60].ms,max_ms:times.at(-1).ms,
    slowest_second:times.at(-1).seconds,slowest_submit_ms:times.at(-1).submit_ms,review_frame_repeat:"identical"
  };
  console.log(JSON.stringify(measurementRecord));
  assert.ok(measurementRecord.max_ms<60,"A low-quality frame exceeded 60 ms");
  if(process.argv.includes("--record")) {
    await writeFile(path("results/film.json"),JSON.stringify(measurementRecord,null,2)+"\n");
  }
} finally {
  await browser?.close();
  server.close();
}
