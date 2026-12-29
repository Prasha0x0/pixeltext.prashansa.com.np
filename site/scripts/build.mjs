import {build} from "esbuild";
import {mkdir, cp, copyFile, rm} from "node:fs/promises";
import "./assets.mjs";
await rm("dist", {recursive:true, force:true});
await mkdir("dist", {recursive:true});
await cp("public/ocr","dist/ocr",{recursive:true});
await copyFile("index.html","dist/index.html");
await copyFile("src/lab/lab.css","dist/lab.css");
await build({entryPoints:["src/lab/main.ts","src/lab/engine.ts"], bundle:true, loader:{".html":"text"}, splitting:true, format:"esm", outdir:"dist", minify:true, legalComments:"linked"});
await mkdir("dist/samples");
await copyFile("../data/demo/menu.png","dist/samples/menu.png");

await mkdir("dist/fonts");
await copyFile("../data/fonts/TiroDevanagariMarathi-Regular.ttf","dist/fonts/tiro.ttf");
await copyFile("../data/fonts/Tiro-OFL.txt","dist/fonts/OFL.txt");
