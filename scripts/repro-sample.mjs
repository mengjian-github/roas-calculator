import { chromium } from 'playwright';

const base = process.env.BASE || 'http://localhost:4173';
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));

await page.goto(base + '/', { waitUntil: 'networkidle' });

const sample = {
  'ad-spend': '2400',
  'attributed-revenue': '2500',
  'price-per-order': '50',
  'goods-cost': '-15',
  'delivery-cost': '5',
};

for (const [id, v] of Object.entries(sample)) {
  const el = await page.$(`[data-tool-input="${id}"]`);
  if (!el) { console.log('MISSING INPUT', id); continue; }
  await el.fill(v);
}
await page.waitForTimeout(300);

const errors = await page.$$eval('.bench__field-error, .bench__error, [role="alert"]', (ns) =>
  ns.map((n) => n.className + ' :: ' + n.textContent.trim())
);
console.log('ERRORS:', JSON.stringify(errors, null, 2));

const vals = await page.$$eval('[data-tool-input]', (ns) =>
  ns.map((n) => n.getAttribute('data-tool-input') + '=' + n.value)
);
console.log('VALUES:', JSON.stringify(vals));

await browser.close();
