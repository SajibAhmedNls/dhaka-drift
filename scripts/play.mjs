// Plays the game in a real browser and saves screenshots:
//   npx vite --port 5199   then   node scripts/play.mjs <folder>
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const out = process.argv[2] || 'shots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const problems = [];

async function open(name, save, job) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 });
  await ctx.addInitScript((s) => { if (!localStorage.length) localStorage.setItem('dhaka-drift-save', JSON.stringify(s)); }, save);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`${name}: ${e.stack}`));
  await page.goto('http://localhost:5199/');
  await page.waitForFunction(() => window.game);
  try { await job(page, (s) => page.screenshot({ path: `${out}/${name}-${s}.png` })); } catch (e) { problems.push(`${name}: ${e.message}`); }
  await ctx.close();
}
const check = (ok, text) => { if (!ok) problems.push(`FAILED: ${text}`); };
const all = { coins: 9000, maps: ['city', 'desert', 'snow'], cars: { buriganga: {}, meghna: {}, bengal: {} } };
const tap = (page, label) => page.getByRole('button', { name: label, exact: true }).tap();

const drive = (map, time, storm, car) => open(`${map}-${time}${storm ? '-storm' : ''}`, { ...all, map, time, storm, car }, async (page, shot) => {
  await tap(page, 'Play');
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => { const r = game.run; r.stats.top = 40; });
  // Keep the road just around the car clear so the picture is of driving, not a crash.
  await page.evaluate(() => { setInterval(() => { const r = game.run; if (r) r.traffic = r.traffic.filter((t) => Math.abs(t.x - r.x) > 2.4 || t.ahead > 45); }, 15); });
  await page.waitForTimeout(6000);
  await page.evaluate(() => { const r = game.run; for (let i = 0; i < 7; i++) r.coinItems.push({ x: r.x - 3.5, ahead: 12 + i * 6 }); });
  await page.waitForTimeout(80);
  await shot('drive');
  const info = await page.evaluate(() => ({ d: game.run.distance, calls: game.renderer.info.render.calls, tris: game.renderer.info.render.triangles }));
  console.log(map, time, storm, JSON.stringify(info));
  check(info.d > 100, `${map} moved`);
});

await Promise.all([
  open('menus', all, async (page, shot) => {
    await page.waitForTimeout(500); await shot('home');
    for (const s of ['Garage', 'Maps', 'Missions', 'Settings']) { await tap(page, s); await page.waitForTimeout(400); await shot(s.toLowerCase()); await tap(page, 'Back'); }
    await tap(page, 'Garage'); await tap(page, 'Next');
    await page.locator('[data-do=buyCar]').tap();
    check(await page.evaluate(() => game.save.car === 'padma' && game.save.coins === 8600), 'buying a car');
    await page.reload(); await page.waitForFunction(() => window.game);
    check(await page.evaluate(() => game.save.car === 'padma'), 'progress survives a restart');
  }),
  open('touch', {}, async (page, shot) => {
    await tap(page, 'Play');
    const cdp = await page.context().newCDPSession(page);
    const mid = async (id, fx) => { const b = await page.locator(id).boundingBox(); return { x: b.x + b.width * fx, y: b.y + b.height / 2 }; };
    const gas = { ...await mid('#gas', 0.5), id: 1 }, right = { ...await mid('#steer', 0.8), id: 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gas] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gas, right] });
    await page.waitForTimeout(700); await shot('two-fingers');
    const s = await page.evaluate(() => ({ x: game.run.x, v: game.run.speed }));
    check(s.x > 2.5 && s.v > 15, `gas and steer together ${JSON.stringify(s)}`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.locator('#pause').tap(); check(await page.evaluate(() => game.mode === 'paused'), 'pause'); await shot('pause');
    await tap(page, 'Resume');
    await page.evaluate(() => { const r = game.run; r.coins = 45; r.distance = 1200; r.traffic = [{ id: 999, kind: 'bus', lane: r.lane, x: r.x, ahead: 14, cruise: 0, speed: 0, w: 2.4, l: 9.5, look: 0 }]; });
    await page.waitForFunction(() => game.mode === 'crash'); await page.waitForTimeout(350); await shot('crash');
    await page.getByText('Play again').waitFor(); await page.waitForTimeout(200); await shot('over');
    check(await page.evaluate(() => game.save.coins > 100), 'coins and mission rewards booked');
    await tap(page, 'Play again');
    await page.locator('#pause').tap(); await tap(page, 'End run');
    const paid = await page.evaluate(() => game.save.coins);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    check(await page.evaluate((c) => game.mode === 'menu' && game.save.coins === c, paid), 'a run ended from pause stays ended');
    await tap(page, 'Play'); check(await page.evaluate(() => game.mode === 'drive' && game.run.distance < 50), 'play again');
  }),
  open('swipe', { control: 'swipe' }, async (page) => {
    await tap(page, 'Play');
    const cdp = await page.context().newCDPSession(page);
    const at = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 200, id: 1 }] });
    await page.evaluate(() => { setInterval(() => { if (game.run) game.run.traffic = []; }, 10); });
    await at('touchStart', 500); for (const x of [480, 460, 440]) await at('touchMove', x); await at('touchEnd');
    await page.waitForTimeout(900);
    check(await page.evaluate(() => game.run.lane === 1 && Math.abs(game.run.x + 1.75) < 0.2), 'one swipe moves one lane');
  }),
]);
await Promise.all([drive('city', 'day', false, 'buriganga'), drive('city', 'night', true, 'meghna'), drive('desert', 'sunset', false, 'bengal')]);
await Promise.all([drive('desert', 'day', true, 'meghna'), drive('snow', 'day', false, 'meghna'), drive('snow', 'night', true, 'bengal')]);
await browser.close();
console.log(problems.length ? problems.join('\n') : 'ALL CHECKS PASSED');
process.exit(problems.length ? 1 : 0);
