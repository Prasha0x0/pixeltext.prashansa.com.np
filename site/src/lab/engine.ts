import type { PSM, Worker } from "tesseract.js";

export interface Settings {
  lang: string;
  psm: string;
  enhance: boolean;
  enlarge: boolean;
}
export interface Word {
  text: string;
  confidence: number;
  box: [number, number, number, number];
}
export interface Reading {
  text: string;
  width: number;
  height: number;
  words: Word[];
  confidence: number;
  ms: number;
  settings: Settings;
}

const maxImageSide = 16_384;

export function prepare(image: HTMLImageElement, settings: Settings) {
  const {naturalWidth: w, naturalHeight: h} = image;
  const longest = Math.max(w, h);
  const zoom = settings.enlarge && longest < 1600 ? Math.min(2.5, 2000 / longest) : 1;
  const scale = Math.min(zoom, Math.sqrt(8_000_000 / (w * h)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d", {willReadFrequently: settings.enhance})!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (settings.enhance) {
    const bitmap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = bitmap.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const lum = pixels[i]*0.299 + pixels[i+1]*0.587 + pixels[i+2]*0.114;
      pixels[i] = pixels[i+1] = pixels[i+2] = (lum-128)*1.35 + 128;
    }
    ctx.putImageData(bitmap, 0, 0);
  }
  return canvas;
}

export class Reader {
  private worker?: Worker;
  private language?: string;
  private langPath: string;
  constructor(langPath = "/ocr/lang") { this.langPath = langPath; }

  async dispose() {
    await this.worker?.terminate();
    this.worker = undefined;
    this.language = undefined;
  }

  async read(url: string, name: string, settings: Settings): Promise<Reading> {
    const start = performance.now();
    const image = new Image();
    image.src = url;
    try { await image.decode(); }
    catch {
      if (/\.hei[cf]$/i.test(name)) throw new Error("This browser cannot open this HEIC or HEIF image. Export it as JPEG or PNG.");
      throw new Error("This browser could not decode the picture.");
    }
    const {naturalWidth: width, naturalHeight: height} = image;
    if (width > maxImageSide || height > maxImageSide) {
      throw new Error("This picture is too wide or tall. Resize it to 16,384 pixels or less on each side and try again.");
    }
    try {
      return await this.recognize(image, width, height, settings, start);
    } catch {
      await this.dispose();
      throw new Error("The reader could not process this picture. Try a smaller JPEG or PNG, or read it again.");
    }
  }

  private async recognize(image: HTMLImageElement, width: number, height: number, settings: Settings, start: number): Promise<Reading> {
    const canvas = prepare(image, settings);
    if (!this.worker || this.language !== settings.lang) {
      await this.dispose();
      const modulePath = "/ocr/tesseract.esm.min.js";
      const api: typeof import("tesseract.js") = (await import(/* @vite-ignore */ modulePath)).default;
      const {createWorker, OEM} = api;
      this.worker = await createWorker(settings.lang, OEM.LSTM_ONLY, {
        workerPath: "/ocr/worker.min.js", corePath: "/ocr/core", langPath: this.langPath,
        cachePath: "pixeltext-" + this.langPath.split("/").pop(), workerBlobURL: false
      });
      this.language = settings.lang;
    }
    await this.worker.setParameters({tessedit_pageseg_mode: settings.psm as PSM, classify_enable_learning: "0"});
    const {data} = await this.worker.recognize(canvas, {}, {text: true, blocks: true});
    const sx = width / canvas.width, sy = height / canvas.height;
    const words: Word[] = [];
    for (const block of data.blocks ?? []) for (const para of block.paragraphs)
      for (const line of para.lines) for (const {text, confidence, bbox} of line.words)
        words.push({text, confidence, box: [bbox.x0*sx, bbox.y0*sy, bbox.x1*sx, bbox.y1*sy]});
    return {text: data.text.trim(), confidence: data.confidence, words, width, height,
            settings: {...settings}, ms: Math.round(performance.now()-start)};
  }
}
