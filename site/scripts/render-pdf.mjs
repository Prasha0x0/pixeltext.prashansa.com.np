import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import {
  decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFHexString,
  PDFName, PDFNumber, PDFRawStream,
} from 'pdf-lib';
import { withBrowser } from './preview.mjs';
import config from '../site.config.mjs';

function preserveNepaliText(pdf, examples) {
  const kids = PDFName.of('K');
  const language = PDFName.of('Lang');
  const pageRef = PDFName.of('Pg');
  const byPage = new Map();
  let index = 0;
  function visit(node) {
    if (node instanceof PDFArray) {
      for (let i = 0; i < node.size(); i++) visit(node.lookup(i));
    } else if (node instanceof PDFDict) {
      if (node.get(language)?.decodeText() === 'ne') {
        const leaf = node.lookup(kids, PDFDict);
        const id = leaf.lookup(kids, PDFNumber).asNumber();
        const page = String(leaf.get(pageRef));
        if (!byPage.has(page)) byPage.set(page, new Map());
        assert.ok(index < examples.length, 'Unexpected Nepali text tag in the PDF');
        byPage.get(page).set(id, PDFHexString.fromText(examples[index++]));
      } else {
        visit(node.lookup(kids));
      }
    }
  }
  visit(pdf.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict));
  assert.equal(index, examples.length, 'Missing Nepali text tags in the PDF');

  for (const page of pdf.getPages()) {
    const lines = byPage.get(String(page.ref));
    if (!lines) continue;
    const stream = page.node.lookup(PDFName.of('Contents'), PDFRawStream);
    const source = new TextDecoder().decode(decodePDFRawStream(stream).decode());
    // Chromium emits ActualText for individual shaped clusters. PDF readers can
    // insert spaces between them. Keep the glyphs and map each tagged line as a whole.
    const updated = source.replace(
      /^\/NonStruct <<\/MCID (\d+) >>BDC\n((?:\/Span<<\/ActualText [^\n]* BDC\n[\s\S]*?^EMC\n|^(?!EMC$).*\n)*)^EMC$/gm,
      (original, id, glyphs) => {
        const text = lines.get(Number(id));
        if (!text) return original;
        lines.delete(Number(id));
        const commands = glyphs.replace(/^\/Span<<\/ActualText [^\n]* BDC\n([\s\S]*?)^EMC\n/gm, '$1');
        return '/Span <</MCID ' + id + ' /ActualText ' + text + '>> BDC\n' + commands + 'EMC';
      },
    );
    assert.equal(lines.size, 0, 'Missing Nepali text spans in the PDF');
    page.node.set(PDFName.of('Contents'), pdf.context.register(pdf.context.flateStream(updated)));
  }
}

if (config.pages.paper)
  await withBrowser(async (origin, browser) => {
    const page = await browser.newPage({ javaScriptEnabled: false, colorScheme: 'light' });
    await page.goto(origin + '/paper/');
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(async (domain) => {
      for (const a of document.links)
        if (a.origin === location.origin)
          a.href = 'https://' + domain + a.pathname + a.search + a.hash;
      await document.fonts.ready;
    }, config.domain);
    const examples = await page.locator('.error-gallery [lang="ne"]').allTextContents();
    const pdf = await PDFDocument.load(
      await page.pdf({
        preferCSSPageSize: true,
        printBackground: true,
        tagged: true,
        outline: true,
      }),
    );
    preserveNepaliText(pdf, examples);
    pdf.setTitle(config.name + ' | Paper');
    pdf.setAuthor(config.author);
    pdf.setSubject(config.description);
    await writeFile('dist/paper/' + config.slug + '.pdf', await pdf.save());
    console.log(pdf.getPageCount() + ' paper pages');
  });
