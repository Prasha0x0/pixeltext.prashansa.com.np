import test from "node:test";
import assert from "node:assert/strict";
import {PictureQueue} from "../src/lab/queue.ts";
import type {Reading, Settings} from "../src/lab/engine.ts";
const settings: Settings = {lang:"eng", psm:"6", enhance:false, enlarge:false};
function fixture() {
  const jobs: {name:string, settings:Settings, complete:()=>void}[] = [];
  const queue = new PictureQueue((_url,name,settings)=>new Promise(resolve=>{
    jobs.push({name,settings,complete:()=>resolve({text:name,settings} as Reading)});
  }),()=>{});
  return {jobs,queue};
}
const tick = ()=>new Promise(resolve=>setImmediate(resolve));
test("pictures arriving during recognition wait and receive their own text",async ()=>{
  const {jobs,queue} = fixture();
  const first = queue.add("a","first",settings);
  const second = queue.add("b","second",settings);
  queue.select(first.id);
  queue.select(second.id);
  assert.equal(queue.active?.state,"queued");
  jobs[0].complete(); await tick();
  assert.equal(queue.active?.id,second.id);
  assert.equal(second.reading,undefined);
  assert.equal(first.reading?.text,"first");
  assert.equal(jobs[1].name,"second");
  jobs[1].complete(); await tick();
  assert.equal(queue.active?.reading?.text,"second");
});
test("removal drops queued work and ignores late completions",async ()=>{
  const {jobs,queue} = fixture();
  const first = queue.add("a","first",settings);
  const second = queue.add("b","second",settings);
  queue.remove(second.id); queue.remove(first.id);
  jobs[0].complete(); await tick();
  assert.equal(first.reading,undefined); assert.equal(queue.active,undefined); assert.equal(jobs.length,1);
});
test("each submission snapshots its language and rapid retries coalesce",async ()=>{
  const {jobs,queue} = fixture();
  const changed = {...settings};
  queue.add("a","first",changed); changed.lang = "nep";
  queue.retry(changed); queue.retry(changed);
  assert.equal(jobs.length,1); assert.equal(jobs[0].settings.lang,"eng");
  jobs[0].complete(); await tick();
  queue.retry(changed); queue.retry(changed);
  assert.equal(jobs.length,2); assert.equal(jobs[1].settings.lang,"nep");
  jobs[1].complete(); await tick();
  assert.equal(queue.active?.reading?.settings.lang,"nep");
});
test("a decode failure leaves the next picture runnable",async ()=>{
  const queue = new PictureQueue(async (_url,name)=>{
    if (name==="bad") throw Error("decode failure");
    return {text:name} as Reading;
  },()=>{});
  const bad = queue.add("a","bad",settings);
  const good = queue.add("b","good",settings);
  await tick();
  assert.equal(bad.state,"failed"); assert.equal(good.reading?.text,"good");
});
