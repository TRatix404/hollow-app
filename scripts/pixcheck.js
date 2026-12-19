/* pixcheck.js —— 像素地板门：不看声明值，只看渲染出来的字和它脚下那块面。
 *
 * 为什么要这么一道门：docs/03 §6 的验收口径全是「渲染后实测」，因为 CSS 的声明值会骗人——
 * 半透明面板叠在极光画布上、渐变把某一条带子洗白、token 写的是 A 而组件混的是 B。
 *
 * 用法（要先有一个开着 CDP 的实例）：
 *   npm run start:debug                       # 带 CDP 起 example（9333）
 *   npm run pixcheck -- --app=example         # 默认按该程序路由表的 gate 页面 × 方案 × 明暗
 *   npm run pixcheck -- --app=shell           # 空壳首页同样过像素门
 *   node scripts/pixcheck.js --pages=/themes  # 只查某几页
 *   node scripts/pixcheck.js --out=.tmp/px.json
 * 越线 = 退出码 1（可直接接进 CI 或提交前检查）。
 *
 * 四条防骗口径（每一条都是先被骗过一次才写进来的，详见 03 §6 第 5/10 条）：
 *   1) 导航后注入 transition:none / animation:none：入场 stagger 和 320ms 主题过渡会把
 *      「还没淡进来的按钮」拍成一片纯面板色，看着像脸、其实是背景。
 *   2) 每个样本回读 theme/mode，确认截图时确实是那一套方案：两轮扫描并发抢同一个 CDP
 *      页面时，native/dark 读到过 everforest 的字色，假数据长得跟真数据一模一样。
 *   3) computed backgroundColor 与截图主簇差 >150 就记「可疑」，不当越线：那通常是截到了覆盖层。
 *   4) 采样窗只留字身那一段：左右让出一个圆角半径（两端半圆外是背后的 panel），竖向取 32%~85%
 *      （顶部高光只铺约 1/4 高），再把面簇限定在离 computed bg ≤90 的同族里。
 *      少了这条，绿色版自检报了 7 条 1.18~1.49 的假越线；加上以后 claude 黑夜实心 4.68、
 *      solarized 黑夜主操作 4.63 这类真问题仍然报得出来——收紧窗口不以漏检为代价。
 *
 * 依赖：只有 Node 自带的 zlib + 全局 fetch/WebSocket（Node ≥ 22）。无 npm 包。
 */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
/* 页面与方案清单从所选程序的路由表读（--app=shell|example，默认 example）：
   新页在表里 gate:true 一填就自动进门 4，--pages/--schemes 仍可手动覆盖。 */
const APP = arg('app', 'example');
if (!/^[a-z0-9][a-z0-9_-]*$/.test(APP)) { console.error('非法 --app：' + APP); process.exit(2); }
const APP_DIR = APP === 'shell' ? path.join(__dirname, '..') : path.join(__dirname, '..', APP);
const APP_ROUTES = require(path.join(APP_DIR, 'web', 'assets', 'app-routes.js'));
const ROUTE = require(path.join(__dirname, '..', 'web', 'assets', 'hollow-routes.js')).create(APP_ROUTES);
const CDP = 'http://127.0.0.1:' + arg('port', '9333');
const BASE = arg('base', 'http://127.0.0.1:7911');
/* optional 页面不在盘上时（套用空壳删掉范例页），门4 自动跳过，不拿 404 去截图 */
const GATE = ROUTE.gatePages().filter((u) => {
  const r = ROUTE.routes.find((x) => x.url === u);
  return !r || !r.optional || fs.existsSync(path.join(APP_DIR, 'web', r.html));
});
const PAGES = arg('pages', GATE.join(',')).split(',');
const SCHEMES = arg('schemes', ROUTE.schemes.join(',')).split(',');
const APPEAR = ['light', 'dark'];
const OUT = arg('out', path.join('.tmp', 'pixcheck.json'));
const FLOOR_SMALL = 4.5, FLOOR_LARGE = 3.0, FLOOR_HOVER = 4.3;
/* 扫描前记下用户当前的配色与明暗档，结束时原样恢复，不让测试偏好落进 .profile/ui.json */
let ORIG = null;

let ws, seq = 0; const pend = new Map();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function send(m, p) { return new Promise((res, rej) => { const id = ++seq; pend.set(id, { res, rej }); ws.send(JSON.stringify({ id, method: m, params: p || {} })); }); }
async function ev(e) { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; }
async function restorePrefs() {
  if (!ORIG) return;
  await ev(`(async function(o){
    try { localStorage.setItem('hollow.appearance', o.appearance); } catch (e) {}
    try {
      if (window.HollowHost && HollowHost.invoke) await HollowHost.invoke('setScheme', { scheme: o.scheme });
    } catch (e) {}
    PW.setScheme(o.scheme);
    PW.setAppearance(o.appearance);
  })(${JSON.stringify(ORIG)})`);
}

/* ---- 手写 PNG 解码：这里只用到 8bit RGB/RGBA，不想为一个探针引依赖 ---- */
function decode(buf) {
  let p = 8, w = 0, h = 0, ct = 0, bd = 8, idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), data = buf.slice(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bd = data[8]; ct = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const ch = ct === 6 ? 4 : 3, bpp = ch * (bd === 16 ? 2 : 1);
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)], line = raw.slice(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride), cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0, v = line[x];
      let r;
      if (ft === 0) r = v; else if (ft === 1) r = v + a; else if (ft === 2) r = v + b;
      else if (ft === 3) r = v + ((a + b) >> 1);
      else { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      cur[x] = r & 255;
    }
    cur.copy(out, y * stride); prev = cur;
  }
  return { w, h, bpp, data: out };
}
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
const ratio = (a, b) => { const hi = Math.max(lum(a), lum(b)), lo = Math.min(lum(a), lum(b)); return (hi + 0.05) / (lo + 0.05); };
const hex = (c) => '#' + [c.r, c.g, c.b].map((x) => ('0' + Math.round(x).toString(16)).slice(-2)).join('');
const dist = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
/* 抗锯齿混色：像素落在 ink→face 连线的中间段，不是一块独立的面 */
const blendOff = (c, ink, face) => {
  const dr = face.r - ink.r, dg = face.g - ink.g, db = face.b - ink.b;
  const d2 = dr * dr + dg * dg + db * db;
  if (!d2) return 999;
  const t = ((c.r - ink.r) * dr + (c.g - ink.g) * dg + (c.b - ink.b) * db) / d2;
  if (t <= 0.04 || t >= 0.96) return 999;
  const pr = ink.r + t * dr, pg = ink.g + t * dg, pb = ink.b + t * db;
  return Math.abs(c.r - pr) + Math.abs(c.g - pg) + Math.abs(c.b - pb);
};
function parse(s) {
  if (!s) return null;
  let m = /rgba?\(([^)]+)\)/.exec(s);
  if (m) { const q = m[1].split(/[ ,/]+/).filter(Boolean); return { r: +q[0], g: +q[1], b: +q[2], a: q[3] === undefined ? 1 : +q[3] }; }
  m = /color\(\s*(srgb|display-p3)[^)]*?([^)]*)\)/.exec(s);
  if (m) { const parts = s.slice(s.indexOf(m[1]) + m[1].length).split('/'); const nums = parts[0].trim().split(/[\s,]+/).map(parseFloat);
    return { r: nums[0] * 255, g: nums[1] * 255, b: nums[2] * 255, a: parts[1] ? parseFloat(parts[1]) : 1 }; }
  return null;
}
function faceClusters(img) {
  const map = new Map();
  for (let i = 0; i < img.data.length; i += img.bpp) {
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    const k = ((r >> 4) << 4) | ((g >> 4) << 2) | (b >> 4);
    const e = map.get(k) || { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b; map.set(k, e);
  }
  const total = img.data.length / img.bpp;
  return [...map.values()].filter((e) => e.n / total >= 0.05)
    .map((e) => ({ p: e.n / total, r: e.r / e.n, g: e.g / e.n, b: e.b / e.n }))
    .sort((a, b) => b.p - a.p);
}

const KILL = "(function(){var s=document.getElementById('probe-kill');if(!s){s=document.createElement('style');s.id='probe-kill';" +
  "s.textContent='*,*::before,*::after{transition:none!important;animation:none!important}';document.head.appendChild(s);}return 1;})()";
/* 参与验收的元件：带字的状态件。悬停态另说，这里量的是常态。 */
const PICK = `(function(){
  var all=[].slice.call(document.querySelectorAll('.pbtn, .pchip.on, .chip.on, .seg.on, .pseg button.on, .tab.on, button.pselect'))
    .filter(function(b){var r=b.getBoundingClientRect();var cs=getComputedStyle(b);
      return r.width>20&&r.height>14&&r.right>0&&r.left<window.innerWidth&&
        cs.visibility!=='hidden'&&parseFloat(cs.opacity)>0.5&&b.textContent.trim().length&&!b.disabled;});
  var out=[],seen={};
  all.forEach(function(b){var t=b.textContent.trim().slice(0,6);var key=b.className+'|'+t;if(seen[key])return;seen[key]=1;
    var r=b.getBoundingClientRect();
    out.push({key:key,t:t,cls:b.className.replace(/\\s+/g,'.'),
      color:getComputedStyle(b).color,fs:parseFloat(getComputedStyle(b).fontSize),
      fw:parseInt(getComputedStyle(b).fontWeight,10)});});
  return out.slice(0,26);})()`;
const READ = `(function(k){var b=[].slice.call(document.querySelectorAll('.pbtn, .pchip, .chip, .seg button, .pseg button, .tab, button.pselect'))
  .find(function(x){var q=x.getBoundingClientRect();return q.width>20&&q.height>14&&x.className+'|'+x.textContent.trim().slice(0,6)===k;});
  if(!b)return null;b.scrollIntoView({block:'center'});var r=b.getBoundingClientRect();var cs=getComputedStyle(b);
  return {x:r.left,y:r.top,w:r.width,h:r.height,c:cs.color,bg:cs.backgroundColor,
    br:(cs.borderTopLeftRadius.indexOf('%')>=0?r.height:parseFloat(cs.borderTopLeftRadius)||0),
    op:cs.opacity,vis:cs.visibility,mode:document.documentElement.getAttribute('data-apple-mode'),
    theme:document.documentElement.className.replace(/\\s+/g,'.')};})`;

(async () => {
  let list;
  try { list = await (await fetch(CDP + '/json/list')).json(); }
  catch (e) { console.error('连不上 CDP：' + CDP + '（先跑 node host/main.js --debugPort=' + CDP.split(':').pop() + '）'); process.exit(2); }
  const BASE_PORT = BASE.split(':')[2] || '7911';
  const t = list.find((x) => x.type === 'page' && new RegExp(BASE_PORT).test(x.url));
  if (!t) { console.error('CDP 里没有 ' + BASE + ' 的页面'); process.exit(2); }
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.addEventListener('message', (m) => { const x = JSON.parse(m.data); if (x.id && pend.has(x.id)) { const p = pend.get(x.id); pend.delete(x.id); x.error ? p.rej(new Error(x.error.message)) : p.res(x.result); } });
  await send('Page.enable'); await send('Runtime.enable');
  await ev(KILL);
  ORIG = await ev(`(function(){
    var ap = 'auto';
    try { ap = localStorage.getItem('hollow.appearance') || 'auto'; } catch (e) {}
    return { scheme: PW.scheme || 'native', appearance: ap };
  })()`);

  const cells = [], fails = [], suspect = [], rows = [];
  for (const pg of PAGES) {
    await send('Page.navigate', { url: BASE + pg }); await wait(2600);
    await ev(KILL);
    /* 页内子页面页签也进门4：点开每个 .tab[data-tab] 后再取可见控件，子页不留白 */
    const tabs = await ev(`(function(){return [].map.call(document.querySelectorAll('.tab[data-tab]'),function(t){return t.getAttribute('data-tab');});})()`);
    const views = tabs.length ? tabs : [''];
    for (const sc of SCHEMES) for (const ap of APPEAR) {
      await ev(`(function(){PW.setAppearance('${ap}');PW.setScheme('${sc}');})()`); await ev(KILL); await wait(420);
      for (const view of views) {
        if (view) {
          await ev(`(function(){var t=document.querySelector('.tab[data-tab="${view}"]');if(t)t.click();return 1;})()`);
          await ev(KILL); await wait(180);
        }
        const where = pg + (view ? '#' + view : '');
        const btns = await ev(PICK);
        let worst = 99, wn = '';
        for (const b of btns) {
          const rect = await ev(READ + '(' + JSON.stringify(b.key) + ')');
          if (!rect) continue;
          await wait(220);
          const r2 = await ev(READ + '(' + JSON.stringify(b.key) + ')');
          if (!r2 || r2.y < 60 || r2.y + r2.h > 820) continue;               // 视口外/半截的元素不参与
          if (parseFloat(r2.op) < 0.99) { suspect.push(where + ' ' + sc + '/' + ap + ' · ' + b.t + ' 未淡入 opacity=' + r2.op); continue; }
          if (r2.vis !== 'visible') { suspect.push(where + ' ' + sc + '/' + ap + ' · ' + b.t + ' 不可见 vis=' + r2.vis); continue; }
          if (r2.theme.indexOf('hollow-theme-' + sc) < 0 && !(sc === 'native' && !/hollow-theme-/.test(r2.theme))) { suspect.push(where + ' ' + sc + '/' + ap + ' · 方案没生效：' + r2.theme); continue; }
          const rr = Math.min(r2.br || 0, r2.h / 2);
          const padX = Math.min(rr + 1, r2.w / 3);
          const padT = Math.round(r2.h * 0.32), padB = Math.round(r2.h * 0.15);
          const s = await send('Page.captureScreenshot', { format: 'png', clip: { x: r2.x + padX, y: r2.y + padT, width: Math.max(6, r2.w - 2 * padX), height: Math.max(6, r2.h - padT - padB), scale: 2 } });
          const cl = faceClusters(decode(Buffer.from(s.data, 'base64')));
          if (!cl.length) continue;
          const ink = parse(r2.c); if (!ink) continue;
          const own = parse(r2.bg);
          const rawFaces = cl.filter((c) => dist(c, ink) >= 70 && c.p >= 0.08);   // 离字色太近的簇是字的抗锯齿，不是面
          if (!rawFaces.length) continue;
          const main = rawFaces[0];
          /* 透明底的按钮没有 computed bg 可参照，字边抗锯齿的混合色会跨过 p≥8% 门槛；
             它们落在 ink→主面 连线上，去掉后再按最差面算（/themes 的 kanagawa、solarized
             红字按钮就因这一簇假报过 2.43 / 2.65）。实心块没有透明底，照旧全量算。 */
          const faces = (!own || own.a < 0.9)
            ? rawFaces.filter((c) => c === main || blendOff(c, ink, main) > 24)
            : rawFaces;
          if (!faces.length) continue;
          if (own && own.a >= 0.9 && dist(faces[0], own) > 150) { suspect.push(where + ' ' + sc + '/' + ap + ' · ' + b.t + '[' + b.cls + '] 主簇' + hex(faces[0]) + ' vs computed bg' + hex(own) + '（差 ' + dist(faces[0], own) + '）'); continue; }
          const kin = own && own.a >= 0.9 ? faces.filter((f) => dist(f, own) <= 90) : faces;  // 只认同族面簇（含渐变洗白）
          const pool = kin.length ? kin : [faces[0]];
          let v = 99, vc = null;
          for (const f of pool) {
            const fg = ink.a < 1 ? { r: ink.r * ink.a + f.r * (1 - ink.a), g: ink.g * ink.a + f.g * (1 - ink.a), b: ink.b * ink.a + f.b * (1 - ink.a), a: 1 } : ink;
            const x = ratio(fg, f);
            if (x < v) { v = x; vc = f; }
          }
          const need = (b.fs >= 24 || (b.fs >= 18.66 && b.fw >= 700)) ? FLOOR_LARGE : FLOOR_SMALL;
          if (v < worst) { worst = v; wn = b.t + '[' + b.cls + ']'; }
          const rec = { where: where + ' ' + sc + '/' + ap, btn: b.t, cls: b.cls, ink: hex(ink), face: hex(vc), v: +v.toFixed(2), need, mode: r2.mode,
            faces: faces.map((c) => hex(c) + '@' + Math.round(c.p * 100) + '%').join(' ') };
          cells.push(rec);
          if (v < need) fails.push(rec);
        }
        rows.push(where.padEnd(16) + ' ' + sc.padEnd(10) + '/' + ap.padEnd(5) + ' 取样 ' + String(btns.length).padStart(2) + ' · 最差 ' + worst.toFixed(2) + ' · ' + wn);
      }
    }
  }
  rows.forEach((r) => console.log(r));
  console.log('\n低于地板 ' + fails.length + ' 条：');
  fails.forEach((f) => console.log('  ' + f.where + ' · ' + f.btn + '[' + f.cls + '] 字' + f.ink + ' vs 面' + f.face + ' = ' + f.v + '（需' + f.need + '） 面簇: ' + f.faces));
  console.log('\n可疑（不计入越线）' + suspect.length + ' 条：');
  suspect.slice(0, 12).forEach((s) => console.log('  ? ' + s));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ cells, fails, suspect }, null, 1));
  console.log('\n明细写入 ' + OUT + '（' + cells.length + ' 个样本）');
  console.log(FLOOR_HOVER + ' 是悬停档的地板，悬停面由 27-contrast 的 --pw-btn-hover 单独兜（03 §6 第 6 条），本门不模拟悬停。');
  await restorePrefs();
  ws.close();
  process.exit(fails.length ? 1 : 0);
})().catch(async (e) => {
  console.error('ERR ' + e.message);
  try { await restorePrefs(); } catch (_) { }
  process.exit(2);
});
