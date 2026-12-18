const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('@playwright/test');

// Serve `site/` statically on loopback before running this from the repo root.
// Render the reference's seeded SVG filters once using the deployed layout.
async function main() {
  const origin = process.argv[2] || 'http://127.0.0.1:4173';
  if (new URL(origin).hostname !== '127.0.0.1') throw new Error('Use a loopback static server');
  const reference = await fs.readFile(path.join(__dirname, 'assets', 'art.js'), 'utf8');
  const browser = await chromium.launch();
  try {
    for (const width of [390, 768, 1440, 1920, 2560]) {
      const page = await browser.newPage({viewport:{width,height:1080}, reducedMotion:'reduce'});
      await page.route(/\/assets\/art\.v\d+\.js$/, r => r.fulfill({body:reference,contentType:'text/javascript'}));
      await page.goto(origin);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => {
        const canvases = [...document.querySelectorAll('#heroArt canvas')];
        return canvases.length === 4 && canvases.every(c => {
          const ctx=c.getContext('2d');
          const {data} = ctx.getImageData(0, 0, c.width, c.height);
          for (let i = 3; i < data.length; i+=4) if (data[i]) return true;
          return false;
        });
      }, null, { timeout: 30000 });
      const layers = await page.locator('#heroArt canvas').evaluateAll(canvases => canvases.map(c => c.toDataURL('image/webp', .94).split(',')[1]));
      for (const [i, layer] of ['stars','cloud','ink','land'].entries()) {
        await fs.writeFile(path.join(__dirname,'..','site','assets',`sky-${width}-${layer}.v2.webp`), Buffer.from(layers[i],'base64'));
      }
      console.log('Rendered',width,'px');
      await page.close();
    }
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
