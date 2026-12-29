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
      for (const [width, height] of [[360, 844], [390, 844], [430, 844], [320, 568]]) {
        await page.setViewportSize({ width, height });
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
            const showing = mode === 'scene' ? layers.find(el => el.tagName === 'CANVAS')
              : layers.find(el => el.tagName === 'IMG' && el.complete && el.naturalWidth > 0);
            return {
              art: [art.top, art.height],
              artFadesIntoBackground: getComputedStyle(document.querySelector('.film-art')).maskImage
                .startsWith('linear-gradient'),
              chapter: document.querySelector('.scrub output').textContent,
              layersFit: Boolean(showing) && layers.every(el => {
                const box = el.getBoundingClientRect();
                return box.top >= art.top && box.bottom <= art.bottom && box.left >= art.left && box.right <= art.right;
              }),
              screenFits: screen.top === 0 && screen.width === innerWidth && screen.height === innerHeight,
              copyFits: copy.top >= mast.bottom && copyElement.scrollHeight <= copyElement.clientHeight
                && contains(copy, rect('.film-copy a')) && cues.length === 1
                && [...cues[0].children].every(el => contains(copy, el.getBoundingClientRect())
                  && parseFloat(getComputedStyle(el).fontSize) >= 15),
              captionGap: art.top - copy.bottom,
              sceneFits: art.width === innerWidth && art.height >= innerHeight / 3 && art.bottom <= transport.top,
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
          assert.ok(layout.captionGap >= 0, `${at}: artwork overlaps caption by ${-layout.captionGap}px`);
          assert.equal(layout.chapter, chapter, at);
          firstArt ??= layout.art;
          assert.deepEqual(layout.art, firstArt, at + ' chapter changed the artwork position or height');
          for (const key of ['layersFit', 'screenFits', 'copyFits', 'sceneFits', 'controlsFit', 'artFadesIntoBackground']) {
            assert.ok(layout[key], at + ' ' + key + ' ' + JSON.stringify(layout.art));
          }
          assert.equal(layout.overflow, 0, at);
        }
      }
    } finally {
      await page.close();
    }
  }
}
