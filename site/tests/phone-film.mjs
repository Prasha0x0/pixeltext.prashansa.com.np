import assert from 'node:assert/strict';
import sharp from 'sharp';

export async function checkPhoneFilm(origin, browser, mode) {
  // Without script the opening poster and its first caption stay on screen.
  const scripted = mode !== 'poster';
  const frames = scripted
    ? [[2, 'Paper'], [7, 'Scan'], [13, 'Proof'], [19, 'Return']]
    : [[0, 'Paper']];
  let minimumContrast=Infinity;
  for (const colorScheme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, javaScriptEnabled: scripted, colorScheme
    });
    try {
      await page.goto(origin + '/?film=2');
      if (scripted) {
        await page.locator(`#film[data-tier="${mode}"]`).waitFor();
        await page.waitForFunction(() => window.__film);
      }
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [[360, 844], [390, 844], [430, 844], [320, 568]]) {
        await page.setViewportSize({ width, height });
        if (!scripted) await page.reload();
        const poster=page.locator('.film-poster img');
        const asset=height<=650 ? 'compact' : 'tall';
        // The browser swaps the picture source some time after the viewport changes.
        for (let i=0; i<50 && !(await poster.evaluate(img=>img.currentSrc)).endsWith('/'+asset+'.webp'); i++) await page.waitForTimeout(100);
        await poster.evaluate(img=>img.decode());
        assert.ok((await poster.evaluate(img=>img.currentSrc)).endsWith('/'+asset+'.webp'));
        let firstArt;
        for (const [seconds, chapter] of frames) {
          if (scripted) await page.evaluate(t => window.__film.seek(t), seconds);
          const layout = await page.evaluate(mode => {
            const rect = s => document.querySelector(s).getBoundingClientRect();
            const screen = rect('.film-screen'), art = rect('.film-art');
            const copy = rect('.film-copy'), transport = rect('.transport');
            const mast = rect('.mast');
            const copyElement = document.querySelector('.film-copy');
            const cues = [...copyElement.querySelectorAll('.film-cue')]
              .filter(el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
            const targets = [...document.querySelectorAll('.film-copy a, .transport :is(a,summary,input,button)')]
              .filter(el => el.getClientRects().length);
            const contains = (outer, inner) => inner.top >= outer.top && inner.bottom <= outer.bottom
              && inner.left >= outer.left && inner.right <= outer.right;
            const layers = [...document.querySelectorAll('.film-art canvas, .film-art img')];
            const still = layers.find(el => el.closest('.film-stills') && Number(el.style.opacity) === 1);
            const showing = mode === 'scene' ? layers.find(el => el.tagName === 'CANVAS') :
              still ?? document.querySelector('.film-poster img');
            const scrimHeight = parseFloat(getComputedStyle(document.querySelector('.film-screen'), '::before').height);
            return {
              scrimFits: scrimHeight >= copy.bottom && scrimHeight < transport.top,
              art: [art.top, art.height],
              chapter: document.querySelector('.scrub output').textContent,
              layersFit: Boolean(showing) && (!(showing instanceof HTMLImageElement) || (showing.complete && showing.naturalWidth>0)) && layers.every(el => {
                const box = el.getBoundingClientRect();
                return box.top === art.top && box.bottom === art.bottom && box.left === art.left && box.right === art.right;
              }),
              screenFits: screen.top === 0 && screen.width === innerWidth && screen.height === innerHeight,
              copyFits: copy.top >= mast.bottom && copyElement.scrollHeight <= copyElement.clientHeight
                && contains(copy, rect('.film-copy a')) && cues.length === 1
                && [...cues[0].children].every(el => contains(copy, el.getBoundingClientRect())
                  && parseFloat(getComputedStyle(el).fontSize) >= 15),
              caption: {x:Math.floor(copy.x), y:Math.floor(copy.y),
                width:Math.floor(copy.width), height:Math.floor(copy.height)},
              sceneFits: art.top === screen.top && art.left === screen.left
                && art.width === innerWidth && art.bottom === transport.bottom,
              controlsFit: transport.bottom === screen.bottom && targets.every(el => {
                const r = el.getBoundingClientRect();
                const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
                return r.width >= 44 && r.height >= 44
                  && contains(el.closest('.transport') ? transport : copy, r) && el.contains(hit);
              }),
              overflow: document.documentElement.scrollWidth - innerWidth
            };
          }, mode);
          const at = `${width}×${height}, ${seconds}s, ${mode}, ${colorScheme}`;

          assert.equal(layout.chapter, chapter, at);
          firstArt ??= layout.art;
          assert.deepEqual(layout.art, firstArt, at + ' chapter changed the artwork position or height');
          for (const key of ['layersFit', 'screenFits', 'copyFits', 'sceneFits', 'controlsFit', 'scrimFits']) {
            assert.ok(layout[key], at + ' ' + key + ' ' + JSON.stringify(layout.art));
          }
          assert.equal(layout.overflow, 0, at);
          minimumContrast=Math.min(minimumContrast, await checkCaptionBackdrop(page, layout.caption, at));
        }
      }
    } finally {
      await page.close();
    }
  }
  console.log('Phone '+mode+', both themes: lowest caption contrast '+minimumContrast.toFixed(2)+':1');
}

async function checkCaptionBackdrop(page, clip, at) {
  // Hide only the HTML ink, preserving its layout and the player’s own scrim.
  const sheet = await page.evaluateHandle(() => {
    const style = new CSSStyleSheet();
    style.replaceSync('.film-copy > * { opacity: 0 !important; }');
    document.adoptedStyleSheets.push(style);
    return style;
  });
  let image, rawScene;
  try {
    image = await page.screenshot({clip});
    await sheet.evaluate(style => style.insertRule('.film-screen::before { visibility:hidden !important; }'));
    rawScene = await page.screenshot({clip});
  } finally {
    await sheet.evaluate(style => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s!==style); });
    await sheet.dispose();
  }
  const {data, info} = await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const linear = v => v<=10 ? v/3294.6 : ((v/255+.055)/1.055)**2.4;
  let lightest = 0;
  for (let i=0;i<data.length;i+=info.channels) {
    lightest = Math.max(lightest,.2126*linear(data[i])+.7152*linear(data[i+1])+.0722*linear(data[i+2]));
  }
  // Use the dimmer amber proof mark as a conservative bound for all copy.
  const proofInk = .2126+.7152*linear(211)+.0722*linear(154);
  const contrast = (proofInk+.05)/(lightest+.05);
  assert.ok(contrast>=4.5, `${at}: caption contrast ${contrast.toFixed(2)}`);

  // Check the artwork with the scrim removed. A dark printed stroke on
  // paper has light pixels on both sides. A plain paper edge has only one.
  const gray = await sharp(rawScene).greyscale().raw().toBuffer();
  const {width, height} = info;
  let strokes = 0;
  for (let y=3;y<height-3;y++) {
    for (let x=3;x<width-3;x++) {
      const i=y*width+x;
      const across=Math.min(gray[i-3], gray[i+3]);
      const down=Math.min(gray[i-3*width], gray[i+3*width]);
      if (Math.max(across,down)-gray[i] > 48) strokes++;
    }
  }
  assert.ok(strokes < width*height*.0005, `${at}: printed detail behind caption`);
  return contrast;
}
