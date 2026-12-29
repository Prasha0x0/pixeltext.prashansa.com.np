import {mkdir, copyFile, readdir, stat, writeFile, readFile} from "node:fs/promises";
import {createHash} from "node:crypto";

const base = "public/ocr";
await mkdir(base+"/core", {recursive:true});
await mkdir(base+"/lang", {recursive:true});
for (const file of ["tesseract.esm.min.js","tesseract.min.js.LICENSE.txt"])
  await copyFile("node_modules/tesseract.js/dist/"+file,base+"/"+file);
const workerDiagnostics = await readFile("scripts/ocr-diagnostics.js");
const worker = await readFile("node_modules/tesseract.js/dist/worker.min.js");
await writeFile(base+"/worker.min.js", Buffer.concat([workerDiagnostics, Buffer.from("\n"), worker]));
for (const file of await readdir("node_modules/tesseract.js-core")) {
  if (file.endsWith("lstm.wasm.js")) await copyFile("node_modules/tesseract.js-core/"+file, base+"/core/"+file);
}
const models = {};
for (const code of (await readdir("node_modules/@tesseract.js-data")).sort()) {
  const file = base+"/lang/"+code+".traineddata.gz";
  await copyFile("node_modules/@tesseract.js-data/"+code+"/4.0.0_best_int/"+code+".traineddata.gz", file);
  const bytes = (await stat(file)).size;
  if (bytes >= 25*1024**2) throw Error("Model too large: "+code);
  models[code] = {bytes, sha256:createHash("sha256").update(await readFile(file)).digest("hex")};
}
await writeFile(base+"/models.json", JSON.stringify(models,null,2)+"\n");

await copyFile("node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt",base+"/worker.min.js.LICENSE.txt");
await copyFile("node_modules/tesseract.js/LICENSE.md",base+"/LICENSE.md");
await copyFile("node_modules/tesseract.js-core/LICENSE",base+"/core/LICENSE");
await mkdir('public/fonts',{recursive:true});
await mkdir('public/samples',{recursive:true});
await mkdir('public/plates',{recursive:true});
await copyFile('../data/fonts/TiroDevanagariMarathi-Regular.ttf','public/fonts/tiro.ttf');
await copyFile('../data/fonts/Tiro-OFL.txt','public/fonts/OFL.txt');
await copyFile('../data/demo/tea-card.webp','public/samples/tea-card.webp');
await copyFile('../data/demo/menu.png','public/samples/menu.png');
for (const item of JSON.parse(await readFile('../results/errors.json','utf8')))
  await copyFile('../'+item.path,'public/plates/'+item.id+'.png');

// Use the same patch of the menu in each step of the inspection plate.
const {default:sharp} = await import('sharp');
const menu=JSON.parse(await readFile('../results/menu.json','utf8'));
const words=menu.words.filter(word=>word.text==='Milk'||word.text==='tea').filter(word=>word.box[1]<430);
const left=Math.min(...words.map(word=>word.box[0]))-12;
const top=Math.min(...words.map(word=>word.box[1]))-12;
const width=Math.max(...words.map(word=>word.box[2]))-left+12;
const height=Math.max(...words.map(word=>word.box[3]))-top+12;
const patch=await sharp('../data/demo/menu.png').extract({left,top,width,height}).greyscale().png().toBuffer();
await writeFile('public/plates/grey.png',patch);
const mask=await sharp(patch).threshold(140).png().toBuffer();
const pixels=await sharp(mask).greyscale().raw().toBuffer();
const bands=[];
for(let y=0;y<height;y++){
  const occupied=pixels.subarray(y*width,(y+1)*width).some(value=>value===0);
  if(!occupied)continue;
  if(bands.at(-1)?.end===y) bands.at(-1).end++;
  else bands.push({start:y,end:y+1});
}
function overlay(shapes) {
  return Buffer.from('<svg width="'+width+'" height="'+height+'">'+shapes.join('')+'</svg>');
}
await sharp(mask).composite([{input:overlay(bands.map(({start,end})=>
  `<rect x="0" y="${start}" width="${width}" height="${end-start}" fill="#5f9aa6" fill-opacity=".24"/>`))}]).png().toFile('public/plates/lines.png');
await sharp(patch).composite([{input:overlay(words.map(({box:[x,y,r,b]})=>
  `<rect x="${x-left}" y="${y-top}" width="${r-x}" height="${b-y}" fill="none" stroke="#266c79"/>`))}]).png().toFile('public/plates/words.png');
