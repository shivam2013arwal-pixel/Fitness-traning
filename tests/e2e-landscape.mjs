// End-to-end check of the landscape build at phone-sized viewports.
//
//   npm run build
//   npm i -D playwright && npx playwright install chromium
//   node tests/e2e-landscape.mjs dist /tmp/saanjh-shots
//
// Multitouch is driven through the Chrome DevTools Protocol so two fingers can
// be held down at the same time, exactly like on a phone.
import { chromium } from 'playwright';
import http from 'http';
import fs from 'fs';
import path from 'path';

const dist = process.argv[2] ?? 'dist';
const shots = process.argv[3] ?? '/tmp/saanjh-shots';
fs.mkdirSync(shots, { recursive: true });

const server = http.createServer((req, res) => {
  let p = req.url.split('?')[0];
  if (p === '/') p = '/index.html';
  const f = path.join(dist, p);
  fs.readFile(f, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'content-type': p.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch();

async function open(viewport, init) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  await page.goto(url);
  await page.waitForTimeout(700);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const drag = async (from, to) => {
    await touch('touchStart', [{ x: from.x, y: from.y, id: 7 }]);
    for (let i = 1; i <= 6; i++) {
      await touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 6, y: from.y + ((to.y - from.y) * i) / 6, id: 7 }]);
      await page.waitForTimeout(20);
    }
    await touch('touchEnd', []);
  };
  return { ctx, page, errors, touch, drag };
}

const state = (page) =>
  page.evaluate(() => {
    const e = window.__saanjh;
    return {
      phase: e.phase,
      paused: e.paused,
      timer: e.timer,
      p1: { x: e.p1.x, y: e.p1.y, hp: e.p1.hp, state: e.p1.state, grounded: e.p1.grounded },
      p2: { x: e.p2.x, y: e.p2.y, hp: e.p2.hp, state: e.p2.state },
      wins: [...e.wins],
      fps: e.fpsValue,
      vw: e.renderer.vw,
      screen: e.debugScreen,
    };
  });

// Centre of a touch control in CSS pixels.
const controlCenter = (page, id) =>
  page.evaluate((cid) => {
    const el = [...document.querySelectorAll('.tc')].find((n) => n.textContent.trim() === cid.toUpperCase());
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }, id);

const waitForPhase = (page, phase, timeout = 8000) =>
  page.waitForFunction((p) => window.__saanjh && window.__saanjh.phase === p, phase, { timeout });

/* ------------------------------------------------------------------ */
/* 1. Full match flow on a 16:9 phone viewport                          */
/* ------------------------------------------------------------------ */
{
  const { ctx, page, errors, touch, drag } = await open({ width: 640, height: 360 });
  await page.screenshot({ path: `${shots}/01-menu-16x9.png` });
  let s = await state(page);
  check('menu runs attract mode', s.phase === 'attract' && s.screen === 'menu');

  await page.getByText('FIGHT', { exact: true }).tap();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${shots}/02-loading.png` });
  await waitForPhase(page, 'intro');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}/03-round-intro.png` });
  await waitForPhase(page, 'fight');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/04-fight-16x9.png` });
  s = await state(page);
  check('fight started, timer counting', s.phase === 'fight' && s.timer < 60 && s.timer > 55, `timer=${s.timer.toFixed(2)}`);

  const hud = await page.evaluate(() => {
    const st = document.querySelector('.stage').getBoundingClientRect();
    const pause = document.querySelector('button[aria-label="Pause"]').getBoundingClientRect();
    return { stage: { w: st.width, h: st.height }, pause: { x: pause.left, y: pause.top, w: pause.width, h: pause.height } };
  });
  check('stage fills 16:9 viewport', Math.abs(hud.stage.w - 640) < 1 && Math.abs(hud.stage.h - 360) < 1);
  check('pause button inside screen', hud.pause.x >= 0 && hud.pause.x + hud.pause.w <= 640 && hud.pause.y >= 0);

  // Control geometry: no overlaps, all inside the stage, big enough for thumbs.
  const rects = {};
  for (const id of ['left', 'right', 'punch', 'kick', 'jump', 'block']) rects[id] = await controlCenter(page, id);
  let inside = true;
  let minGap = Infinity;
  const ids = Object.keys(rects);
  for (const id of ids) {
    const r = rects[id];
    if (!r || r.x - r.w / 2 < 0 || r.x + r.w / 2 > 640 || r.y - r.h / 2 < 0 || r.y + r.h / 2 > 360) inside = false;
    for (const other of ids) {
      if (other <= id) continue;
      const o = rects[other];
      minGap = Math.min(minGap, Math.hypot(r.x - o.x, r.y - o.y) - (r.w + o.w) / 2);
    }
  }
  const smallest = Math.min(...ids.map((i) => rects[i].w));
  check('all six controls inside the stage', inside);
  check('controls do not overlap', minGap > 8, `min gap ${minGap.toFixed(1)}px`);
  check('controls are thumb sized', smallest >= 80, `smallest ${smallest.toFixed(0)}px`);
  check(
    'movement bottom-left, actions bottom-right',
    rects.left.x < 320 && rects.right.x < 320 && ['punch', 'kick', 'jump', 'block'].every((i) => rects[i].x > 320),
  );

  // The CPU is stubbed out so the checks below are deterministic.
  await page.evaluate(() => {
    const idle = { left: false, right: false, punch: false, kick: false, jump: false, block: false, punchPressed: false, kickPressed: false, jumpPressed: false };
    window.__saanjh.ai2.think = () => idle;
  });

  // Simultaneous multitouch: hold RIGHT with one finger, tap PUNCH with another.
  const before = await state(page);
  const r = rects.right;
  const pu = rects.punch;
  const k = rects.kick;
  const j = rects.jump;
  const b = rects.block;
  await touch('touchStart', [{ x: r.x, y: r.y, id: 1 }]);
  await page.waitForTimeout(250);
  const moving = await state(page);
  check('holding RIGHT walks forward', moving.p1.x > before.p1.x + 20, `x ${before.p1.x.toFixed(0)} -> ${moving.p1.x.toFixed(0)}`);
  await touch('touchStart', [{ x: r.x, y: r.y, id: 1 }, { x: pu.x, y: pu.y, id: 2 }]);
  await page.waitForTimeout(60);
  const pressed = await page.evaluate(() => [...document.querySelectorAll('.tc.pressed')].map((n) => n.textContent.trim()).sort());
  const during = await state(page);
  check('two buttons pressed at once', pressed.length === 2 && pressed.includes('RIGHT') && pressed.includes('PUNCH'), pressed.join(','));
  check('punch comes out while moving', during.p1.state === 'punch', during.p1.state);
  await page.screenshot({ path: `${shots}/05-multitouch.png` });
  await touch('touchEnd', []);
  await page.waitForTimeout(500);

  // PUNCH lands
  await page.evaluate(() => {
    const e = window.__saanjh;
    e.p1.x = 700;
    e.p2.x = 890;
    e.p2.state = 'idle';
    e.p2.hp = 100;
  });
  const hp0 = (await state(page)).p2.hp;
  await touch('touchStart', [{ x: pu.x, y: pu.y, id: 1 }]);
  await page.waitForTimeout(40);
  await touch('touchEnd', []);
  await page.waitForTimeout(250);
  const hp1 = (await state(page)).p2.hp;
  check('punch damages the opponent', hp1 < hp0, `hp ${hp0} -> ${hp1}`);

  // KICK lands harder
  await page.evaluate(() => {
    const e = window.__saanjh;
    e.p1.state = 'idle';
    e.p2.x = e.p1.x + 220;
    e.p2.state = 'idle';
  });
  await page.waitForTimeout(100);
  const hp2 = (await state(page)).p2.hp;
  await touch('touchStart', [{ x: k.x, y: k.y, id: 1 }]);
  await page.waitForTimeout(40);
  await touch('touchEnd', []);
  await page.waitForTimeout(300);
  const hp3 = (await state(page)).p2.hp;
  check('kick deals more damage than punch', hp2 - hp3 > hp0 - hp1, `kick ${(hp2 - hp3).toFixed(0)} vs punch ${(hp0 - hp1).toFixed(0)}`);
  await page.screenshot({ path: `${shots}/06-kick.png` });

  // JUMP
  await touch('touchStart', [{ x: j.x, y: j.y, id: 1 }]);
  await page.waitForTimeout(40);
  await touch('touchEnd', []);
  await page.waitForTimeout(220);
  const air = await state(page);
  check('jump leaves the ground', !air.p1.grounded && air.p1.y < 880, `y=${air.p1.y.toFixed(0)}`);
  await page.screenshot({ path: `${shots}/07-jump.png` });
  await page.waitForTimeout(800);
  check('jump lands again', (await state(page)).p1.grounded);

  // BLOCK: hold block, get hit by a punch.
  await page.evaluate(() => {
    const e = window.__saanjh;
    e.p1.state = 'idle';
    e.p2.x = e.p1.x + 190;
    e.p2.state = 'idle';
    e.p2.hp = 100;
    e.p1.hp = 100;
  });
  await touch('touchStart', [{ x: b.x, y: b.y, id: 1 }]);
  await page.waitForTimeout(120);
  check('holding BLOCK enters block state', (await state(page)).p1.state === 'block');
  await page.evaluate(() => {
    const e = window.__saanjh;
    e.p2.state = 'punch';
    e.p2.t = 0;
    e.p2.hasHit = false;
    e.p2.facing = -1;
  });
  await page.waitForTimeout(300);
  await touch('touchEnd', []);
  check('blocking reduces damage to a chip', (await state(page)).p1.hp >= 99, `hp=${(await state(page)).p1.hp}`);
  await page.screenshot({ path: `${shots}/08-block.png` });

  // Pause / resume
  await page.locator('button[aria-label="Pause"]').tap();
  await page.waitForTimeout(200);
  const p1 = await state(page);
  await page.screenshot({ path: `${shots}/09-paused.png` });
  await page.waitForTimeout(500);
  const p2 = await state(page);
  check('pause freezes the timer', p1.paused && p2.timer === p1.timer);
  await page.getByText('RESUME', { exact: true }).tap();
  await page.waitForTimeout(300);
  check('resume continues the match', !(await state(page)).paused && (await state(page)).timer < p2.timer);

  // Backgrounding the app pauses the match.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(150);
  check('going to background pauses the match', (await state(page)).paused);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(150);
  check('stays paused after returning (safe resume)', (await state(page)).paused);
  await page.getByText('RESUME', { exact: true }).tap();
  await page.waitForTimeout(200);

  // Custom control editor
  await page.locator('button[aria-label="Pause"]').tap();
  await page.waitForTimeout(150);
  await page.getByText('EDIT CONTROLS', { exact: true }).tap();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${shots}/10-editor.png` });
  const punch0 = await controlCenter(page, 'punch');
  await drag(punch0, { x: punch0.x + 60, y: punch0.y - 40 });
  await page.waitForTimeout(150);
  const punch1 = await controlCenter(page, 'punch');
  check(
    'dragging a button moves it',
    Math.abs(punch1.x - punch0.x - 60) < 6 && Math.abs(punch1.y - punch0.y + 40) < 6,
    `dx=${(punch1.x - punch0.x).toFixed(1)} dy=${(punch1.y - punch0.y).toFixed(1)}`,
  );

  const handle = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.tc')].find((n) => n.textContent.trim() === 'PUNCH');
    const dot = el.lastElementChild.getBoundingClientRect();
    return { x: dot.left + dot.width / 2, y: dot.top + dot.height / 2 };
  });
  await drag(handle, { x: handle.x + 25, y: handle.y - 25 });
  await page.waitForTimeout(150);
  const punch2 = await controlCenter(page, 'punch');
  check('dragging the corner dot resizes', punch2.w > punch1.w + 30, `${punch1.w.toFixed(0)} -> ${punch2.w.toFixed(0)}`);

  const slider = await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('.editor-panel input[type=range]')];
    const r = inputs[1].getBoundingClientRect();
    return { x: r.left + r.width * 0.5, y: r.top + r.height / 2 };
  });
  await page.touchscreen.tap(slider.x, slider.y);
  await page.waitForTimeout(150);
  const op = await page.evaluate(() => document.querySelectorAll('.editor-panel input[type=range]')[1].value);
  check('opacity slider changes transparency', Math.abs(parseFloat(op) - 0.6) < 0.07, `opacity=${op}`);

  // Drag far outside: must stay clamped inside the stage.
  const kick0 = await controlCenter(page, 'kick');
  await drag(kick0, { x: 5000, y: -3000 });
  await page.waitForTimeout(150);
  const kick1 = await controlCenter(page, 'kick');
  check(
    'button clamped inside screen bounds',
    kick1.x + kick1.w / 2 <= 640.5 && kick1.y - kick1.h / 2 >= -0.5,
    `right=${(kick1.x + kick1.w / 2).toFixed(1)} top=${(kick1.y - kick1.h / 2).toFixed(1)}`,
  );
  await page.screenshot({ path: `${shots}/11-editor-custom.png` });

  await page.getByText('SAVE', { exact: true }).tap();
  await page.waitForTimeout(200);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('saanjh-arena.layout.v1')));
  check('layout saved to storage', !!saved && saved.punch.ox !== 0.63 && saved.punch.opacity === 0.6 && saved.kick.ox < 0.3, JSON.stringify(saved?.punch));
  await page.getByText('RESUME', { exact: true }).tap();
  await page.waitForTimeout(200);
  const punch3 = await controlCenter(page, 'punch');
  check('custom layout is used in the fight', Math.abs(punch3.x - punch2.x) < 2 && Math.abs(punch3.w - punch2.w) < 2);
  await page.screenshot({ path: `${shots}/12-fight-custom-layout.png` });

  // Restore defaults
  await page.locator('button[aria-label="Pause"]').tap();
  await page.waitForTimeout(150);
  await page.getByText('EDIT CONTROLS', { exact: true }).tap();
  await page.waitForTimeout(200);
  await page.getByText('DEFAULTS', { exact: true }).tap();
  await page.waitForTimeout(150);
  await page.getByText('SAVE', { exact: true }).tap();
  await page.waitForTimeout(200);
  const punch4 = await controlCenter(page, 'punch');
  check('restore defaults works', Math.abs(punch4.x - punch0.x) < 2 && Math.abs(punch4.w - punch0.w) < 2, `x=${punch4.x.toFixed(1)} w=${punch4.w.toFixed(0)}`);
  await page.getByText('RESUME', { exact: true }).tap();
  await page.waitForTimeout(200);

  // 30 / 60 FPS
  await page.locator('button[aria-label="Pause"]').tap();
  await page.waitForTimeout(150);
  await page.getByText('SETTINGS', { exact: true }).tap();
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${shots}/13-settings.png` });
  await page.getByText('30 FPS', { exact: true }).tap();
  await page.getByText('DONE', { exact: true }).tap();
  await page.getByText('RESUME', { exact: true }).tap();
  await page.waitForTimeout(1600);
  const f30 = (await state(page)).fps;
  check('30 FPS mode renders at ~30', f30 >= 26 && f30 <= 33, `fps=${f30}`);
  await page.locator('button[aria-label="Pause"]').tap();
  await page.waitForTimeout(150);
  await page.getByText('SETTINGS', { exact: true }).tap();
  await page.waitForTimeout(150);
  await page.getByText('60 FPS', { exact: true }).tap();
  await page.getByText('DONE', { exact: true }).tap();
  await page.getByText('RESUME', { exact: true }).tap();
  await page.waitForTimeout(1600);
  const f60 = (await state(page)).fps;
  check('60 FPS mode renders at ~60', f60 >= 52 && f60 <= 62, `fps=${f60}`);

  // Win two rounds -> VICTORY -> rematch
  for (let round = 0; round < 2; round++) {
    await waitForPhase(page, 'fight', 15000);
    await page.evaluate(() => {
      const e = window.__saanjh;
      e.p1.x = 1100;
      e.p2.x = 1290;
      e.p2.hp = 1;
      e.p2.state = 'idle';
      e.p1.state = 'idle';
    });
    await touch('touchStart', [{ x: pu.x, y: pu.y, id: 1 }]);
    await page.waitForTimeout(40);
    await touch('touchEnd', []);
    await page.waitForTimeout(400);
    if (round === 0) await page.screenshot({ path: `${shots}/14-ko.png` });
    await page.waitForTimeout(3200);
  }
  await page.waitForSelector('text=VICTORY', { timeout: 8000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/15-victory.png` });
  check('victory screen appears after two round wins', true);
  await page.getByText('REMATCH', { exact: true }).tap();
  await waitForPhase(page, 'intro', 8000);
  const re = await state(page);
  check('rematch starts a fresh match', re.wins[0] === 0 && re.wins[1] === 0 && re.p1.hp === 100);

  // Defeat path
  for (let round = 0; round < 2; round++) {
    await waitForPhase(page, 'fight', 15000);
    await page.evaluate(() => {
      const e = window.__saanjh;
      e.p1.x = 1100;
      e.p2.x = 1290;
      e.p1.hp = 1;
      e.p1.state = 'idle';
      e.p2.state = 'punch';
      e.p2.t = 0;
      e.p2.hasHit = false;
      e.p2.facing = -1;
    });
    await page.waitForTimeout(3400);
  }
  await page.waitForSelector('text=DEFEAT', { timeout: 8000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/16-defeat.png` });
  check('defeat screen appears', true);
  await page.getByText('MAIN MENU', { exact: true }).tap();
  await page.waitForTimeout(300);
  const menu = await state(page);
  check('main menu returns from the result screen', menu.screen === 'menu' && menu.phase === 'attract');
  check('no page errors on 16:9', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

/* ------------------------------------------------------------------ */
/* 2. Aspect ratios, letterbox, rotate overlay                          */
/* ------------------------------------------------------------------ */
for (const [name, vp] of [
  ['18x9', { width: 720, height: 360 }],
  ['19.5x9', { width: 780, height: 360 }],
  ['20x9', { width: 800, height: 360 }],
  ['4x3-letterboxed', { width: 768, height: 576 }],
  ['21x9-letterbox', { width: 840, height: 360 }],
  ['tall-phone-20x9', { width: 915, height: 412 }],
]) {
  const { ctx, page, errors } = await open(vp);
  await page.getByText('FIGHT', { exact: true }).tap();
  await waitForPhase(page, 'fight', 10000);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/20-fight-${name}.png` });
  const info = await page.evaluate(() => {
    const st = document.querySelector('.stage').getBoundingClientRect();
    const c = document.querySelector('canvas');
    const e = window.__saanjh;
    return { x: st.left, y: st.top, w: st.width, h: st.height, aspect: st.width / st.height, cw: c.width, ch: c.height, vw: e.renderer.vw };
  });
  const ids = ['left', 'right', 'punch', 'kick', 'jump', 'block'];
  const rects = {};
  for (const id of ids) rects[id] = await controlCenter(page, id);
  let inside = true;
  for (const id of ids) {
    const r = rects[id];
    if (r.x - r.w / 2 < info.x - 0.5 || r.x + r.w / 2 > info.x + info.w + 0.5 || r.y - r.h / 2 < info.y - 0.5 || r.y + r.h / 2 > info.y + info.h + 0.5)
      inside = false;
  }
  check(`${name}: stage aspect clamped to 16:9..20:9`, info.aspect >= 16 / 9 - 0.01 && info.aspect <= 20 / 9 + 0.01, `aspect=${info.aspect.toFixed(3)}`);
  check(`${name}: canvas keeps the stage aspect (no stretch)`, Math.abs(info.cw / info.ch - info.aspect) < 0.01, `${info.cw}x${info.ch}`);
  check(`${name}: controls inside the stage`, inside);
  check(`${name}: no page errors`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// Portrait: rotate overlay.
{
  const { ctx, page, errors } = await open({ width: 360, height: 640 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/30-portrait-rotate.png` });
  const txt = await page.evaluate(() => document.body.innerText);
  check('portrait shows the rotate overlay', /ROTATE YOUR PHONE/i.test(txt));
  check('no page errors in portrait', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// Rotating mid-match: landscape -> portrait pauses; back resumes at the pause menu.
{
  const { ctx, page } = await open({ width: 640, height: 360 }, () =>
    localStorage.setItem('saanjh-arena.settings.v1', JSON.stringify({ autoFullscreen: false })),
  );
  await page.getByText('FIGHT', { exact: true }).tap();
  await waitForPhase(page, 'fight', 10000);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(400);
  check('rotating to portrait pauses the match', (await state(page)).paused);
  await page.setViewportSize({ width: 640, height: 360 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/31-after-rotate.png` });
  const back = await state(page);
  check('back in landscape the stage is restored', back.paused && Math.abs(back.vw - 1920) < 2, `vw=${back.vw.toFixed(1)}`);
  await ctx.close();
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
