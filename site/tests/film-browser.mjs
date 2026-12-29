import assert from 'node:assert/strict';
import {checkPhoneFilm} from './phone-film.mjs';
import {chromium} from 'playwright';
import {withBrowser} from '../scripts/preview.mjs';

await withBrowser(async(origin,browser)=>{
  for (const [width,height] of [[1440,900],[320,568]]) {
    const cold = await browser.newPage({viewport:{width,height}});
    const filmModule = Promise.withResolvers();
    try {
      await cold.route('**/Film.astro_*.js', async route => {
        await filmModule.promise;
        await route.continue();
      });
      await cold.goto(origin+'/?film=2', {waitUntil:'commit'});
      await cold.waitForFunction(() => Array.from(document.styleSheets)
        .some(sheet => sheet.href?.endsWith('/fonts/fonts.css')));
      await cold.evaluate(() => document.fonts.ready);
      const bounds = () => cold.evaluate(() => ['.film-copy','.film-art','.transport'].map(selector => {
        const {x,y,width,height} = document.querySelector(selector).getBoundingClientRect();
        return [x,y,width,height];
      }));
      assert.equal(await cold.locator('[data-play]').isVisible(),false);
      const firstPaint = await bounds();
      filmModule.resolve();
      await cold.locator('[data-play]').waitFor();
      await cold.waitForFunction(() => window.__film);
      await cold.evaluate(() => window.__film.seek(13));
      assert.deepEqual(await bounds(),firstPaint,`${width}×${height} film geometry changed after load or seek`);
    } finally {
      filmModule.resolve();
      await cold.close();
    }
  }
  const page=await browser.newPage({viewport:{width:960,height:540}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(origin);
  await page.locator('#film[data-tier="stills"]').waitFor();
  const motion=page.locator('#still-toggle');
  await page.getByRole('button',{name:'Pause film from header',exact:true}).waitFor();
  await page.getByRole('button',{name:'Pause film',exact:true}).waitFor();
  await motion.click();
  await page.getByRole('button',{name:'Resume film from header',exact:true}).waitFor();
  await page.getByRole('button',{name:'Play film',exact:true}).waitFor();
  await motion.click();
  await page.getByRole('button',{name:'Pause film from header',exact:true}).waitFor();
  assert.ok(await page.locator('html').evaluate(el=>el.hasAttribute('data-still')));
  await page.goto(origin+'/?film=live');
  const canvas=page.locator('#film[data-tier="scene"] canvas[data-thread]');
  await canvas.waitFor();
  await page.getByRole('button',{name:'Pause film',exact:true}).click();
  const slider=page.locator('#film-time');
  async function seek(seconds){
    await slider.evaluate((el,t)=>{el.value=String(t);el.dispatchEvent(new Event('input'));},seconds);
  }
  // Both positions use the same caption. Only the scene moves in this crop.
  const crop={x:460,y:100,width:440,height:310};
  await seek(5);
  await page.waitForTimeout(300);
  const before=await page.screenshot({clip:crop});
  await seek(8);
  let changed=false;
  for(let attempt=0;attempt<12&&!changed;attempt++){
    await page.waitForTimeout(100);
    changed=!before.equals(await page.screenshot({clip:crop}));
  }
  assert.ok(changed,'The scan must draw a new picture when paused and scrubbed');
  assert.deepEqual(errors,[]);
  await page.close();
  await checkPhoneFilm(origin, browser, 'scene');
  const basic=await chromium.launch({args:['--disable-gpu','--disable-software-rasterizer','--disable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    await checkPhoneFilm(origin, basic, 'stills');
    await checkPhoneFilm(origin, basic, 'poster');
    for(const javaScriptEnabled of [true,false]){
      const phone=await basic.newPage({javaScriptEnabled,viewport:{width:320,height:695},reducedMotion:'reduce'});
      await phone.goto(origin);
      const poster=phone.locator('.film-poster img');
      await poster.waitFor();
      assert.ok(await poster.evaluate(img=>img.complete && img.naturalWidth>0));
      assert.ok((await poster.evaluate(img=>img.currentSrc)).endsWith('/film/tall.webp'));
      if(javaScriptEnabled){
        await phone.locator('#film[data-tier="stills"]').waitFor();
        await phone.locator('[data-play]').focus();
        await phone.keyboard.press('Space');
        await phone.getByRole('button',{name:'Play film'}).waitFor();
      } else {
        assert.equal(await phone.locator('[data-play]').isVisible(),false);
        assert.equal(await phone.locator('#film-time').isVisible(),false);
        await phone.getByText('Read the film',{exact:true}).click();
        assert.ok(await phone.getByRole('region',{name:'Film transcript'}).isVisible());
      }
      assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth),320);
      for (const route of ['/','/paper/']) {
        await phone.goto(origin+route);
        const cue=phone.getByText('Scroll the table to see the median columns.');
        assert.ok(await cue.isVisible());
        const table=phone.getByRole('region',{name:'Reader comparison'});
        assert.ok(await table.evaluate(el=>el.scrollWidth>el.clientWidth));
        assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth),320);
      }
      if (!javaScriptEnabled) {
        await phone.goto(origin+'/lab/');
        assert.ok(await phone.locator('#lab-loading').isVisible());
        assert.equal(await phone.locator('#files').isVisible(),false);
        assert.equal(await phone.locator('[data-sample=article]').isVisible(),false);
        assert.equal(await phone.locator('#paste').isVisible(),false);
      }
      await phone.close();
    }
    const lab=await basic.newPage({viewport:{width:390,height:844}});
    await lab.goto(origin+'/lab/');
    const viewResult=lab.getByRole('link',{name:'View extracted text'});
    assert.equal(await viewResult.isVisible(),false);
    await lab.locator('[data-sample=article]').click();
    await lab.locator('#reading-effect[data-renderer="flat"]:visible').waitFor();
    assert.match(await lab.locator('#text').inputValue(),/Morning light/);
    assert.ok(await lab.locator('#copy').isEnabled());
    await viewResult.press('Enter');
    await lab.waitForURL('**/lab/#result');
    assert.ok(await lab.locator('#result').evaluate(el=>el===document.activeElement));
    assert.ok(await lab.locator('#text').evaluate(el=>{
      const bounds=el.getBoundingClientRect();
      return bounds.top>=0 && bounds.bottom<=innerHeight;
    }));
    assert.match(await lab.locator('#text').inputValue(),/Morning light/);
    await lab.locator('#clear').click();
    assert.equal(await viewResult.isVisible(),false);
    await lab.close();
  } finally { await basic.close(); }
  console.log('Live film opened a drawing thread and scrubbed to a new scan position.');
});
