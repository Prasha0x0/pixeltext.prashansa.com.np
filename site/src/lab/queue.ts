import type {Reading, Settings} from "./engine.ts";

export interface Picture {
  id: number;
  url: string;
  name: string;
  state: "queued" | "reading" | "ready" | "failed";
  settings: Settings;
  reading?: Reading;
  error?: string;
}

type Recognize = (url: string, name: string, settings: Settings) => Promise<Reading>;

export class PictureQueue {
  pictures: Picture[] = [];
  selected?: number;
  private serial = 0;
  private waiting: Picture[] = [];
  private busy = false;
  private recognize: Recognize;
  private change: () => void;

  constructor(recognize: Recognize, change: () => void) {
    this.recognize = recognize;
    this.change = change;
  }
  get active() { return this.pictures.find(p => p.id === this.selected); }
  add(url: string, name: string, settings: Settings) {
    const picture: Picture = {url, name, id: ++this.serial, state:"queued", settings:{...settings}};
    this.pictures.push(picture);
    this.selected = picture.id;
    this.waiting.push(picture);
    this.change();
    void this.drain();
    return picture;
  }
  select(id: number) { this.selected = id; this.change(); }
  remove(id: number) {
    this.pictures = this.pictures.filter(p => p.id !== id);
    this.waiting = this.waiting.filter(p => p.id !== id);
    if (id === this.selected) this.selected = this.pictures.at(-1)?.id;
    this.change();
  }
  retry(settings: Settings) {
    const p = this.active;
    if (!p || p.state === "reading" || p.state === "queued") return;
    Object.assign(p, {state:"queued", settings:{...settings}, reading:undefined, error:undefined});
    this.waiting.push(p);
    this.change();
    void this.drain();
  }
  private async drain() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.waiting.length) {
        const p = this.waiting.shift()!;
        p.state = "reading";
        this.change();
        try {
          const result = await this.recognize(p.url, p.name, p.settings);
          if (this.pictures.includes(p)) { p.reading = result; p.state = "ready"; }
        } catch (error) {
          if (this.pictures.includes(p)) {
            p.error = error instanceof Error ? error.message : String(error);
            p.state = "failed";
          }
        }
        this.change();
      }
    } finally { this.busy = false; }
  }
}
