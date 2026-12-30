import panel from "./panel.html?raw";
import {Reader} from "./engine.ts";
import {PictureQueue} from "./queue.ts";
import {sample} from "./samples.ts";

export function mountLab(root: HTMLElement) {
  if (!root.firstElementChild) root.innerHTML = panel;
  const get = <T extends HTMLElement>(id: string)=>root.querySelector<T>("#"+id)!;
  const language = get<HTMLSelectElement>("language"), text = get<HTMLTextAreaElement>("text");
  const notice = get("notice");
  const languages=Object.fromEntries(Array.from(language.options,option=>[option.value,option.text]));
  const layout = get<HTMLSelectElement>("layout");
  const layouts = Object.fromEntries(Array.from(layout.options, option => [option.value, option.text]));
  let sizes: Record<string,{bytes:number}> = {};
  function showSize() {
    const codes = language.value.split("+");
    get("pack").textContent = codes.every(code=>sizes[code]) ?
      "Language download: "+(codes.reduce((n,c)=>n+sizes[c].bytes,0)/1048576).toFixed(2)+" MiB before caching." :
      "The language files load when you start reading.";
  }
  showSize();
  void fetch("/ocr/models.json").then(r=>r.json()).then(data=>{sizes=data; showSize();}).catch(()=>{});
  function clearNotice() { notice.textContent = ""; }
  language.onchange = () => { clearNotice(); showSize(); };
  for (const field of [layout, get("enhance"), get("enlarge")]) field.onchange = clearNotice;
  const settings = ()=>({lang:language.value,psm:layout.value,
    enhance:get<HTMLInputElement>("enhance").checked,enlarge:get<HTMLInputElement>("enlarge").checked});
  let closed = false;
  let pending: Promise<unknown> = Promise.resolve();
  const reader = new Reader();
  const queue = new PictureQueue((url,name,options)=>{
    const task = reader.read(url,name,options);
    pending = task.catch(()=>{});
    return task;
  }, render);
  const gallery = get("gallery");
  const entries = new Map<number, HTMLLIElement>();
  const picker = get<HTMLInputElement>("files");
  function warnBeforeLeaving(event: BeforeUnloadEvent) {
    event.preventDefault();
    event.returnValue = true;
  }

  function remove(id: number) {
    const index = queue.pictures.findIndex(p=>p.id===id);
    const p = queue.pictures[index];
    const moveFocus = entries.get(id)?.contains(document.activeElement);
    clearNotice();
    queue.remove(id);
    if (moveFocus) {
      const next = queue.pictures[index] ?? queue.pictures[index - 1];
      (next ? entries.get(next.id)?.querySelector("button") : picker)?.focus();
    }
    if (p?.url.startsWith("blob:")) URL.revokeObjectURL(p.url);
  }
  const animation = get<HTMLInputElement>("animate");
  let effectCanvas = get<HTMLCanvasElement>("reading-effect");
  let drawing = new AbortController();
  let frame = 0, revision = 0;
  let effect: {dispose():void} | undefined;
  let lastReading: import("./engine").Reading | undefined;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  try {animation.checked = localStorage.getItem("pixeltext-lift") !== "off";} catch {}
  function stopEffect() {
    revision++;
    drawing.abort();
    drawing=new AbortController();
    cancelAnimationFrame(frame);
    effect?.dispose();
    effect = undefined;
    effectCanvas.hidden = true;
  }
  function canAnimate() {
    return animation.checked && !reduced.matches && !document.documentElement.hasAttribute("data-still");
  }
  animation.onchange = () => {
    try {localStorage.setItem("pixeltext-lift",animation.checked?"on":"off");} catch {}
    if (!animation.checked) stopEffect();
    get("replay").hidden=!lastReading?.words.length || !canAnimate();
  };
  const pauseEffect = () => {if (!canAnimate()) stopEffect();get("replay").hidden=!lastReading?.words.length || !canAnimate();};
  reduced.addEventListener("change",pauseEffect);
  document.addEventListener("site:still",pauseEffect);
  async function animateReading(reading: import("./engine").Reading, image: HTMLImageElement, ticket: number) {
    await Promise.all([image.decode(), document.fonts.load("24px Tiro","चिया")]);
    if (ticket !== revision || !canAnimate()) return;
    let scene: {seek(elapsed:number):void;dispose():void} | undefined;
    // A fresh canvas can switch between WebGL and 2D across pictures.
    const canvas = effectCanvas.cloneNode(false) as HTMLCanvasElement;
    effectCanvas.replaceWith(canvas);
    effectCanvas = canvas;
    const signal=drawing.signal;
    if (typeof canvas.transferControlToOffscreen==='function') {
      try {
        const {startLift}=await import('./lift');
        if (signal.aborted) return;
        scene=await startLift(canvas,image,reading,signal,()=>{if(ticket===revision)stopEffect();});
      } catch {
        if(signal.aborted) return;
        effectCanvas=canvas.cloneNode(false) as HTMLCanvasElement;
        canvas.replaceWith(effectCanvas);
      }
    }
    if (!scene) {
      const {flatReading}=await import('../scene/flat-reading');
      if(signal.aborted) return;
      scene=flatReading(effectCanvas,image,reading);
      effectCanvas.dataset.renderer='flat';
    }
    if(signal.aborted){scene.dispose();return;}
    effectCanvas.hidden=false;
    effect = scene;
    const start = performance.now();
    function tick(now:number) {
      if (ticket !== revision) return;
      const elapsed = (now-start)/1000;
      if (elapsed >= 2.5) {stopEffect();return;}
      scene!.seek(elapsed);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  const inspector=get<HTMLSelectElement>("inspect-word");
  const boxes=root.querySelector<SVGSVGElement>("#boxes")!;
  function inspectWord() {
    const index=inspector.selectedIndex-1;
    const word=queue.active?.reading?.words[index];
    boxes.querySelector(".picked")?.classList.remove("picked");
    boxes.children[index]?.classList.add("picked");
    get("word-detail").textContent=word ? word.confidence+"% confidence · box from ("+word.box.slice(0,2).map(Math.round).join(", ")+") to ("+word.box.slice(2).map(Math.round).join(", ")+") px" : "";
  }
  inspector.onchange=inspectWord;
  boxes.addEventListener("click",e=>{
    const rect=e.target instanceof Element ? e.target.closest("rect") : null;
    if(!rect)return;
    inspector.selectedIndex=Array.from(boxes.children).indexOf(rect)+1;
    inspectWord();
  });
  function render() {
    if (closed) return;
    const p = queue.active, r = p?.reading;
    const ids = new Set(queue.pictures.map(item=>item.id));
    for (const [id, entry] of entries) {
      if (!ids.has(id)) {
        entry.remove();
        entries.delete(id);
      }
    }
    for (const item of queue.pictures) {
      const existing = entries.get(item.id);
      if (existing) {
        existing.firstElementChild!.setAttribute("aria-current",String(item===p));
        continue;
      }
      const entry = document.createElement("li"), select = document.createElement("button");
      const thumb = new Image();
      thumb.alt = ""; thumb.src = item.url;
      select.append(thumb, item.name);
      select.setAttribute("aria-current",String(item===p));
      select.onclick = ()=>{clearNotice(); queue.select(item.id);};
      const del = document.createElement("button");
      del.textContent = "Remove";
      del.setAttribute("aria-label","Remove "+item.name);
      del.onclick = ()=>remove(item.id);
      entry.append(select,del);
      gallery.append(entry);
      entries.set(item.id, entry);
    }
    const hasPictures = queue.pictures.length > 0;
    if (hasPictures) window.addEventListener("beforeunload", warnBeforeLeaving);
    else window.removeEventListener("beforeunload", warnBeforeLeaving);
    get("empty-proof").hidden = !!p;
    get("clear").hidden = !queue.pictures.length;
    get<HTMLButtonElement>("run").disabled = !p || ["reading","queued"].includes(p.state);
    root.querySelector<HTMLElement>(".preview")!.hidden = !p || p.state === "failed";
    const photo = get<HTMLImageElement>("photo");
    if (p && photo.getAttribute("src") !== p.url) photo.src = p.url;
    if (!p) photo.removeAttribute("src");
    photo.alt = p?.name ?? "";
    get("status").textContent = !p ? "Add a picture to begin." : p.error ??
      ({queued:"Queued",reading:"Reading",ready:r?.text ? "Finished" : "No readable text",failed:"Could not read"})[p.state]
      +" · "+p.name+" · "+languages[p.settings.lang];
    const attribution = get("read-settings");
    if (r) {
      const used = r.settings;
      attribution.textContent = "Read with "+languages[used.lang]+" · "+layouts[used.psm]
        +" · Enhance contrast "+(used.enhance ? "on" : "off")
        +" · Enlarge small pictures "+(used.enlarge ? "on" : "off");
      if (!r.text) get("status").textContent += ". "+attribution.textContent;
    } else {
      attribution.textContent = "";
    }
    get("result").hidden = !r?.text;
    get("view-result").hidden = !r?.text;
    text.value = r?.text ?? "";
    for (const id of ["copy","download"]) get<HTMLButtonElement>(id).disabled = !text.value;
    get("stats").textContent = r ? r.words.length+" words · "+r.ms+" ms · page confidence "+r.confidence+"%" : "";
    const svg=boxes;
    if(r===lastReading) return;
    svg.replaceChildren();
    get("inspection").hidden=!r?.words.length;
    inspector.replaceChildren(new Option("Choose a word", ""));
    get("word-detail").textContent="";
    get("replay").hidden=!r?.words.length || !canAnimate();
    stopEffect();
    lastReading = r;
    if (r?.words.length && canAnimate()) {
      const ticket = revision;
      frame = requestAnimationFrame(()=>{void animateReading(r,photo,ticket).catch(()=>{
        if (revision===ticket) stopEffect();
      });});
    }
    if (!r) return;
    svg.setAttribute("viewBox",[0,0,r.width,r.height].join(" "));
    for (const word of r.words) {
      inspector.add(new Option(word.text,String(inspector.options.length-1)));
      const [x,y,x1,y1] = word.box;
      const rect = document.createElementNS(svg.namespaceURI,"rect");
      for (const [key,value] of Object.entries({x,y,width:x1-x,height:y1-y})) rect.setAttribute(key,String(value));
      if (word.confidence<90) rect.classList.add("unsure");
      const title = document.createElementNS(svg.namespaceURI,"title");
      title.textContent = word.text+" · "+word.confidence+"%";
      rect.append(title); svg.append(rect);
    }
  }
  function intake(files: Iterable<File>) {
    notice.textContent = "";
    for (const file of files) {
      if (file.size>20*1024**2) {notice.textContent = file.name+" exceeds the 20 MiB limit.";continue;}
      if (!file.type.startsWith("image/") && !/\.(heic|heif|png|jpe?g|webp|gif|bmp|avif|tiff?)$/i.test(file.name)) {
        notice.textContent = "Choose an image file.";continue;
      }
      queue.add(URL.createObjectURL(file),file.name,settings());
    }
  }
  const listeners = new AbortController();
  const options = {signal:listeners.signal};
  const dropTarget=get("choose");
  root.addEventListener("dragenter",e=>{if(e.dataTransfer?.types.includes("Files"))dropTarget.classList.add("over");},options);
  root.addEventListener("dragleave",e=>{if(!root.contains(e.relatedTarget as Node))dropTarget.classList.remove("over");},options);
  for (const id of ["files","camera"]) {
    const input = get<HTMLInputElement>(id);
    input.onchange = ()=>{intake(input.files ?? []);input.value="";};
  }
  root.addEventListener("dragover",e=>e.preventDefault(),options);
  root.addEventListener("drop",e=>{e.preventDefault();dropTarget.classList.remove("over");intake(e.dataTransfer?.files ?? []);},options);
  document.addEventListener("paste",e=>{
    if (e.clipboardData?.files.length) {e.preventDefault();intake(e.clipboardData.files);}
  },options);
  get("paste").onclick = async ()=>{
    try {
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const item of items) {
        const type = item.types.find(t=>t.startsWith("image/"));
        if (type) files.push(new File([await item.getType(type)],"Clipboard picture",{type}));
      }
      if (closed) return;
      if (files.length) intake(files); else notice.textContent = "The clipboard has no picture.";
    } catch {notice.textContent = "Use your browser’s paste shortcut to add a copied picture.";}
  };
  root.querySelectorAll<HTMLButtonElement>("[data-sample]").forEach(b=>b.onclick=()=>{
    clearNotice();
    const kind = b.dataset.sample!;
    if (kind === "menu" || kind === "tea-card") {
      language.value = "nep+eng";
      layout.value = "6";
      showSize();
      notice.textContent = "This sample uses Nepali with English and the text block layout.";
    }
    queue.add(kind==="menu" ? "/samples/menu.png" : kind==="tea-card" ? "/samples/tea-card.webp" : sample(kind),kind,settings());
  });
  get("replay").onclick=()=>{
    const reading=queue.active?.reading;
    if(!reading || !canAnimate())return;
    stopEffect();
    const ticket=revision;
    void animateReading(reading,get<HTMLImageElement>("photo"),ticket).catch(()=>{if(ticket===revision)stopEffect();});
  };
  get("run").onclick = ()=>{clearNotice(); queue.retry(settings());};
  get("clear").onclick = () => {
    queue.pictures.slice().forEach(p=>remove(p.id));
    picker.focus();
  };
  get("copy").onclick = async ()=>{
    try {await navigator.clipboard.writeText(text.value);notice.textContent = "Text copied.";}
    catch {text.focus();text.select();notice.textContent = "Use your browser’s copy shortcut.";}
  };
  get("download").onclick = ()=>{
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text.value],{type:"text/plain;charset=utf-8"}));
    a.download = (queue.active?.name.replace(/\.[^.]*$/,"") || "reading")+".txt";
    a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  render();
  get("lab-controls").inert = false;
  return async ()=>{
    window.removeEventListener("beforeunload", warnBeforeLeaving);
    closed=true;
    stopEffect();
    reduced.removeEventListener("change",pauseEffect);
    document.removeEventListener("site:still",pauseEffect);
    listeners.abort();
    queue.pictures.slice().forEach(p=>remove(p.id));
    await pending;
    await reader.dispose();
    root.replaceChildren();
  };
}
