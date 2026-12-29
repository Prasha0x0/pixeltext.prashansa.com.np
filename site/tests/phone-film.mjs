import assert from 'node:assert/strict';

export async function checkPhoneFilm(origin, browser, mode) {
  // Without script the opening poster and its first caption stay on screen.
  const scripted = mode !== 'poster';
  const frames = scripted
    ? [[2, 'Paper'], [7, 'Scan'], [13, 'Proof'], [19, 'Return']]
    : [[0, 'Paper']];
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
      for (const width of [360, 390, 430]) {
        await page.setViewportSize({ width, height: 844 });
        let firstArtTop;
        for (const [seconds, chapter] of frames) {
          if (scripted) await page.evaluate(t => window.__film.seek(t), seconds);
          const layout = await page.evaluate(mode => {
            const rect = s => document.querySelector(s).getBoundingClientRect();
            const screen = rect('.film-screen'), art = rect('.film-art');
            const copy = rect('.film-copy'), transport = rect('.transport');
            const targets = [...document.querySelectorAll('.film-copy a, .transport :is(a,summary,input,button)')]
              .map(el => el.getBoundingClientRect()).filter(r => r.height > 0);
            const layers = [...document.querySelectorAll('.film-art canvas, .film-art img')];
            const showing = mode === 'scene' ? layers.find(el => el.tagName === 'CANVAS')
              : layers.find(el => el.tagName === 'IMG' && el.complete && el.naturalWidth > 0);
            return {
              artTop: art.top,
              chapter: document.querySelector('.scrub output').textContent,
              layersFit: Boolean(showing) && layers.every(el => {
                const box = el.getBoundingClientRect();
                return box.top >= art.top && box.bottom <= art.bottom && box.left >= art.left && box.right <= art.right;
              }),
              screenFits: screen.top === 0 && screen.width === innerWidth && screen.height === innerHeight,
              copyFits: copy.top >= rect('.mast').bottom && rect('.film-copy a').bottom <= copy.bottom,
              captionGap: art.top - copy.bottom,
              sceneFits: art.width === innerWidth && art.height >= innerHeight / 3 && art.bottom <= transport.top,
              controlsFit: transport.bottom === screen.bottom && targets.every(r => r.width >= 44 && r.height >= 44),
              overflow: document.documentElement.scrollWidth - innerWidth
            };
          }, mode);
          const at = `${width}px, ${seconds}s, ${mode}, ${colorScheme}`;
          assert.ok(layout.captionGap >= 0, `${at}: artwork overlaps caption by ${-layout.captionGap}px`);
          assert.equal(layout.chapter, chapter, at);
          firstArtTop ??= layout.artTop;
          assert.equal(layout.artTop, firstArtTop, at + ' chapter changed the canvas position');
          for (const key of ['layersFit', 'screenFits', 'copyFits', 'sceneFits', 'controlsFit']) assert.ok(layout[key], at + ' ' + key);
          assert.equal(layout.overflow, 0, at);
        }
      }
    } finally {
      await page.close();
    }
  }
}
