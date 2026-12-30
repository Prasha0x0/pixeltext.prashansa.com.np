import assert from "node:assert/strict";
import {readFile,stat,writeFile} from "node:fs/promises";
import {chromium} from "playwright-core";
import sharp from "sharp";
import {serve} from "../scripts/serve.mjs";

const hits = [];
const server = serve();
server.on("request",(req)=>hits.push({method:req.method,path:req.url,body:Boolean(req.headers["content-length"] || req.headers["transfer-encoding"])}));
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const browser = await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try {
  const origin = "http://127.0.0.1:"+server.address().port;
  const page = await browser.newPage({viewport:{width:320,height:750}});
  const errors = [], external = [];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",msg=>{
    if (msg.type()==="error" || /content security policy/i.test(msg.text())) errors.push(msg.text());
  });
  page.context().on("request",req=>{
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin!==origin) external.push(req.url());
  });
  // Arm Chromium's native picker interception before sending the activation key.
  const chooser=page.waitForEvent("filechooser");
  await page.goto(origin+"/lab/");
  const result = page.locator("#result");
  await page.waitForSelector("#choose");
  await page.locator("#files").press("Space");
  const opened=await chooser;
  assert.equal(await opened.element().getAttribute("id"),"files");
  assert.ok(opened.isMultiple());
  await opened.setFiles([]);
  assert.equal(await page.locator("#camera").getAttribute("capture"),"environment");
  assert.equal(await result.isVisible(),false);
  assert.equal(await page.locator("#enhance").isChecked(),false);
  assert.equal(await page.locator("#enlarge").isChecked(),false);
  assert.equal(hits.some(h=>h.path.includes("traineddata")),false);
  await page.waitForFunction(()=>document.getElementById("pack").textContent.includes("MiB"));
  assert.deepEqual(await page.evaluate(()=>fetch("/ocr/models.json").then(r=>r.json())),
                   JSON.parse(await readFile("../results/models.json","utf8")));
  await page.locator("#animate").uncheck();
  const beforeRejectedPictures = hits.length;
  for (const [width,height] of [[32768,64],[64,32768]]) {
    const buffer = await sharp({create:{width,height,channels:3,background:"white"}}).png().toBuffer();
    await page.locator("#files").setInputFiles({name:"oversized.png",mimeType:"image/png",buffer});
    await page.getByText("This picture is too wide or tall.",{exact:false}).waitFor();
    assert.equal(await result.isVisible(),false);
    assert.equal(await page.inputValue("#text"),"");
    await page.getByRole("button",{name:"Remove oversized.png"}).click();
  }
  assert.ok(hits.slice(beforeRejectedPictures).every(h=>!h.path.startsWith("/ocr/")),
    "Oversized pictures must be rejected before the reader loads");
  const pre = hits.length;
  await page.click("[data-sample=article]");
  await result.waitFor();
  assert.match(await page.inputValue("#text"),/Morning light/);
  assert.ok(await page.locator("#boxes rect").count()>2);
  assert.ok(await result.locator("#leave-note").isVisible());
  assert.equal(await page.locator("#text").getAttribute("aria-describedby"),"leave-note");
  assert.deepEqual(errors,[]);
  const cold = hits.slice(pre);
  assert.deepEqual(cold.filter(h=>h.path.endsWith(".gz")).map(h=>h.path),["/ocr/lang/eng.traineddata.gz"]);
  assert.ok(cold.some(h=>h.path.endsWith("wasm.js")));
  assert.ok(cold.some(h=>h.path.endsWith("worker.min.js")));
  const records = [];
  for (const h of cold) records.push({method:h.method,path:h.path,bytes:(await stat("dist"+h.path)).size});
  await page.context().setOffline(true);
  await page.click("[data-sample=quote]");
  await result.waitFor();
  assert.match(await page.inputValue("#text"),/pencil/i);
  await page.context().setOffline(false);
  await page.locator("#animate").check();
  for (const sample of ["receipt","quote","tea-card","menu"]) {
    if(sample==="tea-card")await page.click("#clear");
    await page.click("[data-sample="+sample+"]");
    await result.waitFor();
    assert.ok((await page.inputValue("#text")).trim());
    if (sample==="tea-card") {
      assert.match(await page.inputValue("#text"),/चिया/);
      const attribution = page.locator("#read-settings");
      const original = await attribution.innerText();
      assert.match(original,/नेपाली \+ English · Text block/);
      assert.match(await page.locator("#notice").innerText(),/sample uses/);
      await page.selectOption("#language","jpn");
      await page.selectOption("#layout","8");
      assert.equal(await page.locator("#notice").innerText(),"");
      assert.equal(await attribution.innerText(),original);
      await page.click("#run");
      await page.waitForFunction(()=>!document.querySelector("#run").disabled);
      assert.ok(await result.isVisible());
      assert.match(await attribution.innerText(),/日本語 · Single word · Enhance contrast off · Enlarge small pictures off/);
      assert.deepEqual(errors,[]);
    }
    if (sample==="receipt") {
      await page.waitForSelector("#reading-effect:visible");
      assert.ok(await page.locator("#copy").isEnabled());
      await page.waitForSelector("#reading-effect",{state:"hidden",timeout:8000});
    }
  }
  await page.getByRole("button",{name:"tea-card",exact:true}).click();
  assert.match(await result.locator("#read-settings").innerText(),/日本語 · Single word/);
  assert.equal(await page.locator("#notice").innerText(),"");
  await page.getByRole("button",{name:"menu",exact:true}).click();
  assert.match(await result.locator("#read-settings").innerText(),/नेपाली \+ English · Text block/);
  const menu = JSON.parse(await readFile("../results/menu.json","utf8"));
  assert.equal(await page.inputValue("#text"),menu.text);
  const boxes = await page.locator("#boxes rect").evaluateAll(rects=>rects.map(rect=>{
    const {x,y,width,height}=rect.getBBox();
    return {box:[x,y,x+width,y+height],label:rect.textContent};
  }));
  assert.deepEqual(boxes,menu.words.map(w=>({box:w.box,label:w.text+" · "+w.confidence+"%"})));
  await page.selectOption("#inspect-word","0");
  assert.match(await page.locator("#word-detail").innerText(),new RegExp(menu.words[0].confidence+"%"));
  assert.equal(await page.locator("#boxes rect.picked").count(),1);
  const english = JSON.parse(await readFile("../data/english/manifest.json","utf8"));
  const nepali = JSON.parse(await readFile("../data/nepali/manifest.json","utf8"));
  for (const [item,lang,psm] of [[english[0],"eng","8"],[nepali[0],"nep","7"]]) {
    await page.selectOption("#language",lang); await page.selectOption("#layout",psm);
    await page.locator("#files").setInputFiles("../"+item.path);
    await result.waitFor();
    assert.ok((await page.inputValue("#text")).trim(),"picture "+item.id);
    assert.ok(await page.locator("#boxes rect").count()>0);
  }
  await page.selectOption("#language","eng");
  await page.selectOption("#layout","11");
  await page.locator("#camera").setInputFiles("../data/demo/photo.jpg");
  await result.waitFor();
  assert.ok((await page.inputValue("#text")).trim());
  assert.ok(await page.locator("#boxes rect").count()>0);
  await page.context().grantPermissions(["clipboard-read","clipboard-write"],{origin});
  await page.click("#copy");
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),await page.inputValue("#text"));
  const saved = page.waitForEvent("download");
  await page.click("#download");
  const download = await saved;
  assert.equal(download.suggestedFilename(),"photo.txt");
  assert.equal(await readFile(await download.path(),"utf8"),await page.inputValue("#text"));

  const pasted = (await readFile("../"+nepali[0].path)).toString("base64");
  await page.selectOption("#language","nep");
  await page.selectOption("#layout","7");
  await page.evaluate(async bytes=>{
    const blob=new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type:"image/png"});
    await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);
  },pasted);
  await page.click("#paste");
  await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Finished · Clipboard picture"));
  assert.match(await page.inputValue("#text"),/[\u0900-\u097f]/);
  for (const event of ["paste","drop"]) {
    await page.evaluate(([event,bytes])=>{
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],event+".png",{type:"image/png"}));
      if (event==="paste") document.dispatchEvent(new ClipboardEvent("paste",{clipboardData:transfer}));
      else document.querySelector("#lab").dispatchEvent(new DragEvent("drop",{dataTransfer:transfer}));
    },[event,pasted]);
    await result.waitFor();
    assert.ok((await page.inputValue("#text")).trim());
    assert.match(await page.locator("#status").innerText(),new RegExp(event+"\\.png"));
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const overflow = await page.evaluate(()=>Array.from(document.querySelectorAll("main *"))
    .filter(el=>el.getBoundingClientRect().right>innerWidth+1).map(el=>el.id||el.tagName));
  assert.deepEqual(overflow,[]);
  await page.selectOption("#language","eng");
  await page.selectOption("#layout","6");
  await page.evaluate(async()=>{
    const pageImage=document.createElement("canvas");
    pageImage.width=800;pageImage.height=500;
    const ctx=pageImage.getContext("2d");
    ctx.fillStyle="white";ctx.fillRect(0,0,800,500);
    ctx.font="30px Georgia";ctx.fillStyle="black";
    for(let row=0;row<8;row++) ctx.fillText("tea milk tea milk tea milk tea milk",32,48+row*52);
    const blob=await new Promise(resolve=>pageImage.toBlob(resolve));
    const transfer=new DataTransfer();
    transfer.items.add(new File([blob],"long-page.png",{type:"image/png"}));
    document.querySelector("#lab").dispatchEvent(new DragEvent("drop",{dataTransfer:transfer}));
  });
  await result.waitFor();
  assert.ok(await page.locator("#boxes rect").count()>40);
  await page.waitForSelector("#reading-effect:visible");
  assert.equal(await page.locator("#reading-effect").getAttribute("data-renderer"),"relief");
  await page.click("#replay");
  await page.waitForSelector("#reading-effect:visible");
  assert.ok(await page.locator("#copy").isEnabled());
  await page.locator("#animate").uncheck();
  assert.equal(await page.locator("#reading-effect").isVisible(),false);
  assert.match(await page.inputValue("#text"),/tea milk/i);
  await page.locator("#files").setInputFiles({name:"unsupported.heic",mimeType:"image/heic",buffer:Buffer.from("unreadable")});
  await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Export it as JPEG or PNG"));
  assert.equal(await result.isVisible(),false);
  assert.deepEqual(external,[]); assert.deepEqual(errors,[]);
  for (const h of hits) {
    assert.equal(h.method,"GET"); assert.equal(h.body,false);
    assert.ok(await stat("dist"+h.path),"Request targets a built asset");
    assert.match(h.path,/^\/(?:lab\/|favicon\.svg|site\.webmanifest|theme-init\.js|fonts\/(?:[\w.-]+\.(?:woff2|ttf|css))|_astro\/[\w.-]+\.(?:js|css)|samples\/(?:menu\.png|tea-card\.webp)|ocr\/(?:models\.json|tesseract\.esm\.min\.js|worker\.min\.js|core\/[\w.-]+\.js|lang\/(?:nep|eng|jpn)\.traineddata\.gz))$/);
  }
  if (process.argv.includes("--record")) await writeFile("../results/requests.json",JSON.stringify({scenario:"Cold English article after opening the lab",requests:records},null,2)+"\n");
  else {
    const recorded = JSON.parse(await readFile("../results/requests.json","utf8"));
    // SIMD support may select a different self-hosted core on another processor.
    const comparable = requests => requests.filter(request=>!request.path.startsWith("/ocr/core/"));
    assert.deepEqual(comparable(records),comparable(recorded.requests));
  }
  await page.locator("#clear").click();
  assert.ok(await page.locator("#files").evaluate(el=>el===document.activeElement));
  await page.locator("[data-sample=article]").click();
  await result.waitFor();
  await page.locator("[data-sample=quote]").click();
  await result.waitFor();
  const article = page.getByRole("button", { name: "article", exact: true });
  const quote = page.getByRole("button", { name: "quote", exact: true });
  await article.press("Enter");
  assert.ok(await article.evaluate(el=>el===document.activeElement));
  assert.match(await page.inputValue("#text"),/Morning light/);
  await page.getByRole("button", { name: "Remove article" }).press("Enter");
  assert.ok(await quote.evaluate(el=>el===document.activeElement));
  assert.match(await page.inputValue("#text"),/pencil/i);
  assert.ok(await page.locator("#leave-note").isVisible());
  const warning = page.waitForEvent("dialog");
  const leaving = page.locator(".brand").click({ noWaitAfter: true });
  const dialog = await warning;
  assert.equal(dialog.type(),"beforeunload");
  await dialog.dismiss();
  await leaving;
  assert.match(await page.inputValue("#text"),/pencil/i);
  await page.getByRole("button", { name: "Remove quote" }).press("Enter");
  assert.ok(await page.locator("#files").evaluate(el=>el===document.activeElement));
  assert.equal(await page.locator("#leave-note").isVisible(),false);
  await page.locator(".brand").click();
  await page.waitForURL(origin+"/");
  console.log("Read all samples, a full photo, a photo crop and a synthetic Nepali line at 320px under CSP. Local GETs:", hits.length);
  assert.match(await page.locator("#story").innerText(),
    /Both baseline readers had higher mean character and word error rates on these English crops/);
  assert.match(await page.locator("#story").innerText(),
    /Both filters are off by default\. You can change either switch and read the same picture again\./);
  await page.goto(origin+"/paper/");
  const paper = await page.locator(".paper").innerText();
  assert.match(paper,/clean lines, blurred lines, rotated lines and lines with low contrast/);
  assert.match(paper,/The best_int baseline uses the same Tesseract language files as the browser lab\. The Fast comparison uses different language files\./);
  const offsets = /Circles sit just left of each confidence range midpoint and squares just right\./;
  assert.match(await page.locator("#chartDesc").textContent(),offsets);
  assert.match(await readFile("../figures/calibration.svg","utf8"),offsets);
  console.log("Checked the reviewed story, paper and calibration copy.");
} finally {
  await browser.close(); await new Promise(resolve=>server.close(resolve));
}
