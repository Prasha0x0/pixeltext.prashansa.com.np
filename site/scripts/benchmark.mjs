import { chromium } from "playwright-core";
import { readFile, writeFile, cp, mkdtemp, rm } from "node:fs/promises";
import { serve } from "./serve.mjs";

const temp = await mkdtemp("../.work/bench-");
await cp("dist", temp, {recursive:true});
await cp("../.work/fast", temp+"/ocr/fast", {recursive:true});
await writeFile(temp+"/index.html", "<!doctype html><title>Measurement</title>");
const server = serve(temp);
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const browser = await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const page = await browser.newPage();
try {
  await page.goto("http://127.0.0.1:"+server.address().port);
  const rows = [];
  const variants = [];
  for (const corpus of ["english","nepali"]) {
    const lang = corpus === "english" ? "eng" : "nep";
    for (const enhance of [false,true]) for (const enlarge of [false,true])
      variants.push({corpus, lang, enhance, enlarge, model:"best_int"});
    variants.push({corpus, lang, enhance:false, enlarge:false, model:"fast"});
  }
  variants.push({corpus:"nepali", lang:"nep+eng", enhance:false, enlarge:false, model:"best_int"});
  variants.push({corpus:"demo", lang:"nep+eng", enhance:false, enlarge:false, model:"best_int"});
  const menuOnly = process.argv.includes("--menu-only");
  for (const variant of variants.filter(v=>!menuOnly || v.corpus==="demo")) {
    const {corpus,lang,enhance,enlarge,model} = variant;
    const settings = {lang,enhance,enlarge,psm:{english:"8",nepali:"7",demo:"6"}[corpus]};
    const items = corpus === "demo" ? [{id:"menu",path:"data/demo/menu.png"}] :
      JSON.parse(await readFile("../data/"+corpus+"/manifest.json","utf8"));
    await page.evaluate(async model=>{
      const {Reader} = await import("/engine.js");
      window.reader = new Reader(model === "fast" ? "/ocr/fast" : "/ocr/lang");
    },model);
    for (const item of items) {
      const bytes = await readFile("../"+item.path);
      const reading = await page.evaluate(async ([bytes,name,settings])=>
        window.reader.read("data:image/png;base64,"+bytes,name,settings),
        [bytes.toString("base64"),item.id,settings]);
      if (corpus === "demo") {
        const {ms,...demo} = reading;
        await writeFile("../results/menu.json",JSON.stringify(demo,null,2)+"\n");
      } else rows.push({id:item.id, corpus, model, ...reading});
    }
    await page.evaluate(()=>window.reader.dispose());
    console.log(corpus, lang, model, enhance, enlarge, items.length);
  }
  if (!menuOnly) await writeFile("../results/tesseract.json",JSON.stringify(rows)+"\n");
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
  await rm(temp,{recursive:true});
}
