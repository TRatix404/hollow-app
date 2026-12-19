// ===== hollow-app / host/main.js =====
// Electron 外壳 + 内置静态服务器。这是模板的全部“后端”：
// 没有 Python、没有子进程、没有数据库，起窗即就绪。
//
// 结构约定（改的时候请一起守着）：
//   host/     —— 只有这个文件、preload.js、config.example.json。主进程不写业务。
//   chrome/   —— 运行时注入层（自绘窗控、配色切换、艺术层）。**不改 web/ 的字节**，
//                页面永远能在纯浏览器里打开，注入层只是锦上添花。
//   web/      —— 页面与静态资产，设计系统全在这里。
//   .profile/ —— Electron userData 与窗口位置，按外壳模式分目录；已 gitignore。
//
// 两种外壳模式（HOLLOW_MODE / config.json 的 mode / 命令行 --mode=）：
//   frameless = frame:false，整窗 100% 我们自己画（含三颗灯），钮能跟着 11 套配色换色、带动效。
//   overlay   = titleBarStyle:'hidden' + titleBarOverlay，右上的钮交给系统画（Win11 Snap 布局还在），
//               颜色仍由我们按当前配色方案喂进去。
'use strict';
const BOOT_T0 = Date.now();
const bootMs = () => Date.now() - BOOT_T0;

// ⚠ 用普通 node 跑这个文件也是合法用法：拿不到 Electron 时只起内置静态服务器，
//   页面照样能在浏览器里开（这是「web/ 永远能独立看」这条纪律的验收入口）。
//   注意 require('electron') 在纯 node 下会返回二进制路径字符串，所以必须判 app。
const ELECTRON = (() => { try { return require('electron'); } catch (e) { return null; } })();
const app = ELECTRON && ELECTRON.app;
const BrowserWindow = ELECTRON && ELECTRON.BrowserWindow;
const Menu = ELECTRON && ELECTRON.Menu;
const ipcMain = ELECTRON && ELECTRON.ipcMain;
const shell = ELECTRON && ELECTRON.shell;
const dialog = ELECTRON && ELECTRON.dialog;
const session = ELECTRON && ELECTRON.session;
const http = require('http');
const path = require('path');
const fs = require('fs');

const HERE = __dirname;                              // host/
const MOD = path.join(HERE, '..');                   // 仓库根（共享平台资产）

/* ---------- 程序解析：--app= > HOLLOW_APP > shell ----------
   仓库里有两个程序：
     shell   = 仓库根（最小空壳，web/ 是它的页面根）
     example = <根>/example（样例陈列台，web/ 是它的页面根）
   其余共享平台资产（chrome/、根 web/assets/ 里的设计系统、assets/icon.png）都从仓库根取。 */
function argVal(name) {
  const p = '--' + name + '=';
  const hit = process.argv.find((a) => a.startsWith(p));
  return hit ? hit.slice(p.length) : null;
}
function resolveApp() {
  const id = String(argVal('app') || process.env.HOLLOW_APP || 'shell').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) {
    console.error('[hollow] 非法的程序名：' + id + '（只允许小写字母、数字、- 和 _）');
    process.exit(1);
  }
  const dir = id === 'shell' ? MOD : path.join(MOD, id);
  const metaFile = path.join(dir, 'app.json');
  if (!fs.existsSync(metaFile) || !fs.existsSync(path.join(dir, 'web', 'index.html'))) {
    console.error('[hollow] 找不到程序 ' + id + '（需要 ' + metaFile + ' 与 web/index.html）');
    process.exit(1);
  }
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')) || {}; } catch (e) {
    console.error('[hollow] 读不懂 ' + metaFile + '：' + e.message);
    process.exit(1);
  }
  return { id: id, dir: dir, meta: meta };
}
const APP = resolveApp();
const APP_ROUTES_DEFS = require(path.join(APP.dir, 'web', 'assets', 'app-routes.js'));
const ROUTES = require(path.join(MOD, 'web', 'assets', 'hollow-routes.js')).create(APP_ROUTES_DEFS);
const HOME_HTML = (ROUTES.home() || {}).html || 'index.html';
const BASE = APP.dir;                                // 包根（数据/日志/状态都落在这里）
const WEB_ROOT = path.join(BASE, 'web');             // 程序自己的页面根
const SHARED_WEB_ROOT = path.join(MOD, 'web');       // 共享平台资产兜底根
const LOG_DIR = path.join(BASE, 'logs');
const PROFILE = path.join(BASE, '.profile');
const CHROME_DIR = path.join(MOD, 'chrome');
const ICON = path.join(MOD, 'assets', 'icon.png');

// 「极光藏库」艺术层：与 chrome.css 同一条注入通道，但走 author 层（页面样式之后）。
// ⚠ 这份清单和 preload 的早班车是**两处**：preload 那条才是主通道（dom-ready 太晚，
//   会错过跨文档快照），这里只是兜底。加一个 css 文件必须两边都加，只加这边不会生效。
// 拆成两层：10/20/27 是静态皮肤（token、面、对比度地板），常驻；
// 「背景动效」只决定 30-motion + art.js 这叠极光。装饰可以关，字不能糊。
const ART_DIR = path.join(CHROME_DIR, 'art');
const SKIN_CSS = ['10-tokens.css', '20-surface.css', '27-contrast.css'];
const artCssFiles = (on) => (on ? SKIN_CSS.concat(['30-motion.css']) : SKIN_CSS);
const artCss = (on) => artCssFiles(on).map((f) => path.join(ART_DIR, f))
  .filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');

/* 界面偏好落 <程序目录>/.profile/ui.json：preload 在文档创建时要拿到结论，
   而那时页面脚本还没跑；写两份会漂移（localStorage 还按端口分桶）。 */
const UI_FILE = path.join(PROFILE, 'ui.json');
const VALID_SCHEMES = ROUTES.schemes;
function readUI() {
  try {
    const j = JSON.parse(fs.readFileSync(UI_FILE, 'utf8'));
    return j && typeof j === 'object' ? j : null;
  } catch (e) { return null; }
}
function writeUI(patch) {
  const next = Object.assign(readUI() || {}, patch || {});
  try {
    fs.mkdirSync(PROFILE, { recursive: true });
    fs.writeFileSync(UI_FILE, JSON.stringify(next));
    return { ok: true, ui: next };
  } catch (e) { return { ok: false, error: String((e && e.message) || e), ui: next }; }
}

/* ---------- 日志：进程的输出原样另存到 <程序目录>/logs/<app>-YYYYMMDD.log ----------
   只接一次流层，不在每个 console 调用点各写一遍；写不进去就置坏标记安静退回终端，
   绝不因为日志把程序带崩或递归。未捕获异常记完现场仍退出（不吞异常继续跑）。 */
const LOG_FILE = path.join(LOG_DIR, APP.id + '-' + new Date().toISOString().slice(0, 10) + '.log');
let logBroken = false;
function logTee(kind, chunk) {
  if (logBroken) return;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const text = (Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk))
      .replace(/[\r\n]+$/, '').slice(0, 4096);
    if (!text) return;
    fs.appendFileSync(LOG_FILE, new Date().toTimeString().slice(0, 8) + ' [' + kind + '] ' + text + '\n');
  } catch (e) {
    logBroken = true;
    try { process.stderr.write('[log] 写不进 ' + LOG_FILE + '：' + e.message + '\n'); } catch (e2) { }
  }
}
for (const [name, kind] of [['stdout', 'out'], ['stderr', 'err']]) {
  const stream = process[name];
  const raw = stream.write.bind(stream);
  stream.write = (chunk, enc, cb) => { logTee(kind, chunk); return raw(chunk, enc, cb); };
}
process.on('uncaughtException', (err) => {
  try { console.error('[fatal] uncaughtException', (err && err.stack) || err); } catch (e) { }
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  try { console.error('[fatal] unhandledRejection', (reason && reason.stack) || reason); } catch (e) { }
  process.exit(1);
});

function boundsFile() { return path.join(PROFILE, CFG.mode, 'bounds.json'); }

/* ---------- 配置：命令行 > 环境变量 > config.json > 默认 ---------- */
const CFG = (() => {
  let j = {};
  try { j = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8')); } catch (e) { }
  const pick = (env, key, dft) => argVal(key) || process.env[env] || j[key] || dft;
  const off = (v) => /^(0|false|off|no)$/i.test(String(v).trim());
  const port = parseInt(pick('HOLLOW_PORT', 'port', '7911'), 10);
  return {
    port: port,
    // ⚠ url 必须跟着 port 走：只改端口不改地址，宿主会去 ping 默认端口，
    // 服务其实在别处好好起着，它却干等到超时弹一个模式错误框。
    url: pick('HOLLOW_URL', 'url', 'http://127.0.0.1:' + port + '/'),
    mode: pick('HOLLOW_MODE', 'mode', 'frameless'),
    // 48 = 页面 header.pbar 的实际高度（pw-components.css 的 min-height:48px）。
    // 系统那三颗钮跟这条栏一样高才对齐；inject.js 每次还会量真实高度再校一次。
    barH: parseInt(pick('HOLLOW_BAR_H', 'barH', '48'), 10),
    width: parseInt(pick('HOLLOW_W', 'width', '1440'), 10),
    height: parseInt(pick('HOLLOW_H', 'height', '880'), 10),
    debugPort: argVal('debugPort') || process.env.HOLLOW_DEBUG_PORT || j.debugPort || null,
    // 艺术层总开关：.profile/ui.json 写过就以盘上为准（设置页能现场改），
    // 没写过才回落到 --art= / 环境变量 / config.json，默认开。
    // 这里不能直接用 pick()：它的 || 链会把 JSON 里的 false / 0 当“没设置”落回默认，
    // 于是 config.json 写 "art": false 永远关不掉。逐层取第一次出现的值再判真假。
    art: (() => {
      const u = readUI();
      if (u && typeof u.art === 'boolean') return u.art;
      const cli = argVal('art');
      const raw = cli !== null ? cli
        : (process.env.HOLLOW_ART !== undefined ? process.env.HOLLOW_ART
          : (j.art !== undefined ? j.art : '1'));
      return !off(raw);
    })(),
    // 转场总开关（跨文档 + 页内）。HOLLOW_VT=0 / --vt=0 时 preload 会从文档侧否掉 @view-transition。
    vt: !off(pick('HOLLOW_VT', 'vt', '1')),
    // 配色方案：盘上 ui.json 那份为权威（端口无关）；没写过 / 写坏了回 native。
    scheme: (() => {
      const u = readUI();
      return (u && VALID_SCHEMES.indexOf(u.scheme) >= 0) ? u.scheme : 'native';
    })(),
  };
})();

if (app) {
  app.setName(APP.meta.name || ('hollow-' + APP.id));
  // userData 按程序 + 外壳模式分目录：Electron 的单实例锁跟着 userData 路径认，
  // 两个程序、两种模式互不顶掉；全部落在各自程序目录的 .profile 里，不写 %APPDATA%。
  app.setPath('userData', path.join(PROFILE, CFG.mode));
  try { app.setAppUserModelId(APP.meta.appId || ('com.tratix.hollow.' + APP.id)); } catch (e) { }
}
const WIN_TITLE = APP.meta.title || ('Hollow ' + APP.id);

let win = null;
let isShuttingDown = false;
let pendingFocus = false;

/* ==================================================================
 * 内置静态服务器（替代原架构那个子进程后端）
 * 两条口径：
 *   1) HTML/CSS/JS = no-store，改完文件刷新即生效——模板的开发体验优先；
 *   2) 字体/图片 = 长缓存 + immutable，否则每切一次页重下几 MB 中文字体。
 * 路由支持无后缀地址（/gallery → web/gallery.html），页面里就写 href="/gallery"。
 * ================================================================== */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};
const LONG_CACHE = /\.(woff2?|ttf|otf|png|jpe?g|webp|ico)$/i;

function resolveTarget(rawUrl) {
  let raw = '/';
  try { raw = decodeURIComponent(new URL(rawUrl, CFG.url).pathname); } catch (e) { return null; }
  if (raw.indexOf('\0') >= 0) return null;
  // 站根只从程序自己的 web/ 取（映射到路由表里的 home 那页），不落到共享根；
  // 其余路径先在程序 web/ 找，找不到再去根 web/assets 找共享平台文件。
  const rel = raw === '/' ? '/' + HOME_HTML : raw;
  const roots = [path.resolve(WEB_ROOT)];
  if (path.resolve(SHARED_WEB_ROOT) !== roots[0]) roots.push(path.resolve(SHARED_WEB_ROOT));
  for (const root of roots) {
    const tries = [];
    const direct = path.resolve(root, '.' + rel);
    // 越界判据用 resolve 后的前缀，不用字符串比较：'..\\web2' 这种能把前缀比过去的写法挡掉
    if (direct.startsWith(root + path.sep)) {
      tries.push(direct);
      if (!path.extname(direct)) {
        tries.push(direct + '.html');
        tries.push(path.join(direct, 'index.html'));
      }
    }
    for (const f of tries) {
      try { if (fs.statSync(f).isFile()) return f; } catch (e) { }
    }
  }
  return null;
}

function readFileSafe(target, cb) {
  fs.readFile(target, (err, buf) => cb(err, buf));
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { allow: 'GET, HEAD' }); res.end('405'); return;
  }
  // 健康检查：纯浏览器/脚本验收时用，不需要解析 HTML
  if (req.url === '/api/ping') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify({
      ok: true, app: APP.id, name: APP.meta.name || ('hollow-' + APP.id), title: WIN_TITLE,
      mode: CFG.mode, art: CFG.art, vt: CFG.vt, scheme: CFG.scheme
    }));
    return;
  }
  const target = resolveTarget(req.url);
  if (!target) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('404'); return; }
  const ext = path.extname(target).toLowerCase();
  readFileSafe(target, (err, buf) => {
    if (err) { res.writeHead(500); res.end('500'); return; }
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': LONG_CACHE.test(target) ? 'public, max-age=604800, immutable' : 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
});

function listen(cb) {
  const tryPort = (port, depth) => {
    const s = server.listen({ host: '127.0.0.1', port: port }, () => cb(s.address().port));
    s.on('error', (e) => {
      if (e.code !== 'EADDRINUSE' || depth > 8) { console.log('[server] 起不来：', e.message); return cb(null); }
      console.log('[server] ' + port + ' 被占，试 ' + (port + 1));
      tryPort(port + 1, depth + 1);
    });
  };
  tryPort(CFG.port, 0);
}

/* ---------- 窗口几何 ---------- */
function workBounds() {
  const { workArea } = require('electron').screen.getPrimaryDisplay();
  const GAP_X = 80, GAP_Y = 48;
  const w = Math.max(960, Math.min(CFG.width, workArea.width - 2 * GAP_X));
  const h = Math.max(600, Math.min(CFG.height, workArea.height - 2 * GAP_Y));
  return { x: Math.round(workArea.x + (workArea.width - w) / 2),
           y: Math.round(workArea.y + (workArea.height - h) / 2), width: w, height: h };
}

function frameOpts() {
  if (CFG.mode === 'frameless') return { frame: false, resizable: true };
  return {
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#1c1c1e', symbolColor: '#f5f5f7', height: CFG.barH },
    resizable: true,
  };
}

function appIcon() { return fs.existsSync(ICON) ? ICON : undefined; }

// 存下来的矩形可能已经“看不见”了（副屏拔掉 / 分辨率改了 / 远程会话断开）。
// 判据不是“在主屏里”，而是“与任一显示器的工作区有足够重叠”。
function clampBounds(b) {
  const { screen } = require('electron');
  const MIN_VIS_X = 120, MIN_VIS_Y = 60;
  const visible = screen.getAllDisplays().some((d) => {
    const w = d.workArea;
    const ox = Math.min(b.x + b.width, w.x + w.width) - Math.max(b.x, w.x);
    const oy = Math.min(b.y + b.height, w.y + w.height) - Math.max(b.y, w.y);
    return ox >= MIN_VIS_X && oy >= MIN_VIS_Y;
  });
  if (visible) return b;
  const w = screen.getPrimaryDisplay().workArea;
  const width = Math.min(b.width, w.width);
  const height = Math.min(b.height, w.height);
  return { x: Math.round(w.x + (w.width - width) / 2),
           y: Math.round(w.y + (w.height - height) / 2), width: width, height: height };
}
function loadBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
    if (b && b.width >= 640 && b.height >= 400 && isFinite(b.x) && isFinite(b.y)) return clampBounds(b);
  } catch (e) { }
  return null;
}
function saveBounds() {
  if (!win || isShuttingDown) return;
  try {
    const f = boundsFile();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    // getNormalBounds：最大化/全屏时记的是“还原后的矩形”，否则下次开成一个占满屏的普通窗
    fs.writeFileSync(f, JSON.stringify(win.getNormalBounds()));
  } catch (e) { console.log('[saveBounds] 失败:', e.message); }
}

/* ---------- 启动 splash / 错误页 ----------
 * 与「极光藏库」同一套语言：暗底极光 + 旋转的极光环 + 渐变字标 + 流光进度条。
 * 全是 data: URL 里的内联 CSS（无外链、无字体依赖），@media(prefers-color-scheme)
 * 跟着系统明暗翻——此刻页面那套 localStorage 偏好还没登场。
 * ⚠ 这页永远不能被注入层碰：它没有 header.pbar，也没有 --pw-* token。 */
function splashURI(msg, isErr) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rot = isErr ? '' : 'animation:spin 1.6s cubic-bezier(.45,0,.55,1) infinite;';
  return 'data:text/html;charset=utf-8,' + encodeURIComponent(
    '<!DOCTYPE html><html><head><meta charset="UTF-8">' +
    // 这页只有内联样式，没有脚本：策略收到最紧，顺手把 Electron 的「无 CSP」告警关掉。
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">' +
    '<style>' +
    '*{box-sizing:border-box;margin:0;padding:0}' +
    ':root{--bg:#101013;--ink:#f2f3f7;--dim:rgba(242,243,247,.62);--fine:rgba(242,243,247,.34);' +
    '--panel:#1c1c20;--a1:#5ac8fa;--a2:#ffd60a;--a3:#30d158;--track:rgba(255,255,255,.09)}' +
    '@media (prefers-color-scheme: light){:root{--bg:#f2f3f7;--ink:#1d1d1f;--dim:rgba(29,29,31,.6);' +
    '--fine:rgba(29,29,31,.38);--panel:#fff;--a1:#007aff;--a2:#ffb300;--a3:#28a745;--track:rgba(0,0,0,.08)}}' +
    'html,body{width:100%;height:100%;overflow:hidden}' +
    'body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;' +
    'background:radial-gradient(52vmax 40vmax at 18% 8%,color-mix(in srgb,var(--a1) 16%,transparent),transparent 70%),' +
    'radial-gradient(46vmax 36vmax at 88% 92%,color-mix(in srgb,var(--a2) 12%,transparent),transparent 72%),' +
    'radial-gradient(40vmax 32vmax at 62% 30%,color-mix(in srgb,var(--a3) 7%,transparent),transparent 70%),var(--bg);' +
    'color:var(--ink);font:13px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;' +
    'animation:fade .4s ease both}' +
    '@keyframes fade{from{opacity:0}to{opacity:1}}' +
    '.ring{position:relative;width:46px;height:46px;border-radius:50%;' +
    'background:conic-gradient(from 0deg,transparent 0deg,var(--a1) 120deg,var(--a2) 230deg,transparent 330deg);' +
    'filter:drop-shadow(0 0 14px color-mix(in srgb,var(--a1) 45%,transparent));' + rot + '}' +
    '.ring::after{content:"";position:absolute;inset:5px;border-radius:50%;background:var(--bg)}' +
    '@keyframes spin{to{transform:rotate(360deg)}}' +
    '.ring.err{background:conic-gradient(from 0deg,transparent,#ff6b6b 150deg,transparent 300deg);' +
    'filter:drop-shadow(0 0 12px rgba(255,107,107,.4))}' +
    '.brand{font-size:19px;font-weight:700;letter-spacing:-.01em;' +
    'background:linear-gradient(100deg,var(--ink) 0%,var(--a1) 52%,var(--a2) 100%);' +
    '-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}' +
    '.msg{max-width:440px;text-align:center;color:var(--dim)}' +
    '.msg.err{color:#ff8a8a}' +
    '.hint{color:var(--fine);font-size:12px}' +
    '.bar{width:168px;height:3px;border-radius:2px;background:var(--track);overflow:hidden}' +
    '.bar i{display:block;width:46%;height:100%;border-radius:2px;' +
    'background:linear-gradient(90deg,transparent,var(--a1),var(--a2),transparent);' +
    'animation:sweep 1.5s cubic-bezier(.4,0,.2,1) infinite}' +
    '@keyframes sweep{from{transform:translateX(-110%)}to{transform:translateX(320%)}}' +
    '</style></head><body>' +
    '<div class="ring' + (isErr ? ' err' : '') + '"></div>' +
    '<div class="brand">' + esc(WIN_TITLE) + '</div>' +
    '<div class="msg' + (isErr ? ' err' : '') + '">' + esc(msg) + '</div>' +
    (isErr ? '' : '<div class="bar"><i></i></div>') +
    '</body></html>');
}
async function showSplash(msg) {
  if (!win) return;
  try { await win.loadURL(splashURI(msg || '正在准备页面…', false)); } catch (e) { }
}
async function showFatal(msg) {
  if (!win) return;
  try { await win.loadURL(splashURI(msg, true)); } catch (e) { }
}

/* ---------- 导航 / 外链 / 权限的安全判据 ---------- */
function isSameOrigin(url) {
  try { return new URL(url).origin === new URL(CFG.url).origin; } catch (e) { return false; }
}
/* 只把 http(s) 交给系统浏览器：file: / 自定义协议 / javascript: 一类一律拒绝，
   不把页面里的任意字符串当“可以打开的东西”。 */
function openExternalSafe(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    shell.openExternal(u.href).catch(() => { });
    return true;
  } catch (e) { return false; }
}
function lockPermissions(ses) {
  if (!ses) return;
  try {
    ses.setPermissionRequestHandler((wc, permission, cb) => {
      console.log('[perm] 拒绝权限请求：' + permission);
      cb(false);
    });
    ses.setPermissionCheckHandler((wc, permission) => {
      console.log('[perm] 拒绝权限检查：' + permission);
      return false;
    });
  } catch (e) { console.log('[perm] 无法安装权限闸：', e.message); }
}

/* ---------- 背景动效（艺术层）的现场开合 ----------
   设置页那颗开关不该等重启：关 = 叫 art.js 自己拆台（停 rAF、摘监听、删 #art-bg）再撤动效样式；
   开 = 撤常驻皮肤、灌 10/20/27/30 再跑 art.js。静态皮肤 10/20/27 常驻，不跟装饰开关走。
   皮肤有两条到场路径：removeInsertedCSS 撤这里 insertCSS 那份，preload 早班车那份是
   DOM 里的 <style id="hollow-skin-css / hollow-art-css">，从文档侧摘元素。 */
let artCssKey = '', skinKey = '';
async function injectSkin(wc) {
  if (skinKey) return;
  let css = '';
  try { css = artCss(false); } catch (e) { }
  if (css) {
    try { skinKey = await wc.insertCSS(css, { cssOrigin: 'author' }); }
    catch (e) { console.log('[art] 无法补挂静态皮肤：', e.message); }
  }
}
async function applyArtLive(on) {
  if (!win || win.isDestroyed()) return;
  const wc = win.webContents;
  if (on) {
    if (CFG.vt) {
      try { await wc.executeJavaScript("var s=document.getElementById('hollow-vt-off');if(s)s.remove();", true); } catch (e) { }
    }
    if (skinKey) { try { await wc.removeInsertedCSS(skinKey); } catch (e) { } skinKey = ''; }
    if (artCssKey) { try { await wc.removeInsertedCSS(artCssKey); } catch (e) { } artCssKey = ''; }
    try {
      await wc.executeJavaScript(
        "var k=document.getElementById('hollow-skin-css');if(k&&k.parentNode)k.parentNode.removeChild(k);", true);
    } catch (e) { }
    let css = '';
    try { css = artCss(true); } catch (e) { }
    if (css) {
      try { artCssKey = await wc.insertCSS(css, { cssOrigin: 'author' }); }
      catch (e) { console.log('[art] 无法补挂样式：', e.message); }
    }
    try { await wc.executeJavaScript(fs.readFileSync(path.join(ART_DIR, 'art.js'), 'utf8'), true); }
    catch (e) { console.log('[art] 无法重新执行 art.js：', e.message); }
    return;
  }
  const bye = 'window.__ART_OFF && window.__ART_OFF();' +
    "var c=document.getElementById('hollow-art-css');if(c&&c.parentNode)c.parentNode.removeChild(c);" +
    (CFG.vt ? "if(!document.getElementById('hollow-vt-off')){var s=document.createElement('style');" +
      "s.id='hollow-vt-off';s.textContent='@view-transition{navigation:none!important;}';" +
      '(document.head||document.documentElement).appendChild(s);}' : '');
  try { await wc.executeJavaScript(bye, true); } catch (e) { console.log('[art] 无法移除现场：', e.message); }
  if (artCssKey) { try { await wc.removeInsertedCSS(artCssKey); } catch (e) { } artCssKey = ''; }
  await injectSkin(wc);
}

/* ---------- 建窗 ---------- */
async function createWindow() {
  const b = loadBounds() || workBounds();
  win = new BrowserWindow(Object.assign({
    width: b.width, height: b.height, x: b.x, y: b.y,
    minWidth: 900, minHeight: 560,
    title: WIN_TITLE,
    backgroundColor: '#15151a',
    show: false,
    icon: appIcon(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(HERE, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // preload 要读 chrome/art/* 做首屏注入，暂时不能开 sandbox；页面侧只拿白名单 IPC。
      sandbox: false,
      webviewTag: false,
      spellcheck: false,
      // 极光层/转场要不要由 preload 在文档一开始就挂（跨页快照必须包含环境层）。
      // preload 读不到 CFG，所以把结论从主进程带过去；ui.json 路径也带上，
      // 这样 preload 读的是盘上最新那份（设置页现场改过也立刻对得上）。
      additionalArguments: [
        CFG.art ? '--hollow-art=1' : '--hollow-art=0',
        CFG.vt ? '--hollow-vt=1' : '--hollow-vt=0',
        '--hollow-ui=' + UI_FILE,
        '--hollow-schemes=' + VALID_SCHEMES.join(',')
      ],
    },
  }, frameOpts()));

  win.on('page-title-updated', (e) => { e.preventDefault(); win.setTitle(WIN_TITLE); });
  // 最大化/还原要推给页面：frameless 档那颗中间钮的图标得跟着换
  win.on('maximize', () => { try { win.webContents.send('host:max', true); } catch (e) { } });
  win.on('unmaximize', () => { try { win.webContents.send('host:max', false); } catch (e) { } });

  win.once('ready-to-show', () => {
    console.log('[boot] ready-to-show ' + bootMs() + ' ms');
    win.show();
    if (pendingFocus) { pendingFocus = false; try { win.focus(); } catch (e) { } }
  });

  // 注入：chrome.css 在 dom-ready 就挂（早一帧，避免先闪一下裸页面）。
  // 艺术层（CSS + art.js）由 preload 在**文档一开始**挂——跨文档 View Transition 在
  // 新页 load 那一刻拍快照，等 dom-ready 再灌必然晚于快照，切页看着像刷新了一下。
  // inject.js 留在 did-finish-load（它要补的浮窗、开关都是页面画完才可靠）。
  const isRealPage = () => {
    const cur = win && win.webContents.getURL();
    return !!cur && !cur.startsWith('data:') && !cur.startsWith('about:');
  };
  win.webContents.on('dom-ready', async () => {
    if (!isRealPage()) return;
    try {
      const css = fs.readFileSync(path.join(CHROME_DIR, 'chrome.css'), 'utf8');
      await win.webContents.insertCSS(css, { cssOrigin: 'user-author-override' });
    } catch (e) { console.log('注入 CSS 失败：', e.message); }
    // 皮肤/极光层兜底：preload 早班车已挂过（art 开是 #hollow-art-css，关是 #hollow-skin-css）
    // 就跳过；没挂（例如 HOLLOW_EARLY_ART=0）才从这里补。静态皮肤始终补，不跟动效开关陪葬。
    let early = false;
    try {
      early = await win.webContents.executeJavaScript(
        "!!(document.getElementById('hollow-art-css') || document.getElementById('hollow-skin-css'))", true);
    } catch (e) { }
    if (early) return;
    try {
      const css = artCss(CFG.art);
      if (css) {
        const key = await win.webContents.insertCSS(css, { cssOrigin: 'author' });
        if (CFG.art) artCssKey = key; else skinKey = key;
      }
      if (CFG.art) {
        const artJs = fs.readFileSync(path.join(ART_DIR, 'art.js'), 'utf8');
        await win.webContents.executeJavaScript(artJs, true);
      }
    } catch (e) { console.log('注入皮肤/艺术层失败：', e.message); }
  });

  const attach = () => {
    if (!isRealPage()) return;
    try {
      const js = fs.readFileSync(path.join(CHROME_DIR, 'inject.js'), 'utf8');
      win.webContents.executeJavaScript(js, true).catch((e) => console.log('注入 JS 失败：', e.message));
    } catch (e) { console.log('读 inject.js 失败：', e.message); }
    if (CFG.art) {
      try {
        const artJs = fs.readFileSync(path.join(ART_DIR, 'art.js'), 'utf8');
        win.webContents.executeJavaScript(artJs, true).catch((e) => console.log('注入 art.js 失败：', e.message));
      } catch (e) { console.log('读 art.js 失败：', e.message); }
    }
    console.log('[boot] did-finish-load ' + bootMs() + ' ms');
  };
  win.webContents.on('did-finish-load', attach);
  // 整页导航后 insertCSS 的 key 作废，清掉记账，避免 live 切换去删上一份文档的 key
  win.webContents.on('did-navigate', () => { artCssKey = ''; skinKey = ''; });

  // 导航边界（见 docs/06 §2.1）：同源才留在窗内；外链只认 http/https 并交给系统浏览器；
  // 新窗口一律拒绝；webview 直接拦。链接预览/外部协议注入都在这里断掉。
  win.webContents.on('will-attach-webview', (e) => { e.preventDefault(); });
  win.webContents.on('will-navigate', (e, url) => {
    if (isSameOrigin(url)) return;
    e.preventDefault();
    if (!openExternalSafe(url)) console.log('[nav] 拦截非同源导航：' + String(url).slice(0, 200));
  });
  win.webContents.on('will-redirect', (e, url) => {
    if (isSameOrigin(url)) return;
    e.preventDefault();
    if (!openExternalSafe(url)) console.log('[nav] 拦截非同源跳转：' + String(url).slice(0, 200));
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSameOrigin(url)) {
      win.webContents.loadURL(url).catch((e) => console.log('[nav] 同源新窗口转当前窗失败：', e.message));
      return { action: 'deny' };
    }
    if (!openExternalSafe(url)) console.log('[nav] 拒绝新窗口：' + String(url).slice(0, 200));
    return { action: 'deny' };
  });

  let boundsTimer = null;
  const debouncedSave = () => { clearTimeout(boundsTimer); boundsTimer = setTimeout(saveBounds, 800); };
  win.on('resize', debouncedSave);
  win.on('move', debouncedSave);
  win.on('close', saveBounds);
  win.on('closed', () => { win = null; });

  win.loadURL(splashURI('正在准备页面…', false));
  return win;
}

/* ---------- IPC：窗口控制 + 宿主信息（页面唯一能碰宿主的门）---------- */
const ops = {
  minimize: () => win && win.minimize(),
  maximize: () => win && win.maximize(),
  unmaximize: () => win && win.unmaximize(),
  toggleMaximize: () => { if (!win) return; win.isMaximized() ? win.unmaximize() : win.maximize(); },
  close: () => win && win.close(),
  isMaximized: () => !!(win && win.isMaximized()),
  bounds: () => (win ? win.getBounds() : null),
  workArea: () => require('electron').screen.getPrimaryDisplay().workArea,
  // overlay 档：把系统那三颗钮的颜色交给当前配色方案（「顶栏跟配色统一」的正解）
  setOverlay: (o) => {
    if (!win || CFG.mode !== 'overlay') return false;
    try {
      win.setTitleBarOverlay({ color: o.color, symbolColor: o.symbolColor, height: o.height || CFG.barH });
      return true;
    } catch (e) { console.log('setTitleBarOverlay 失败：', e.message); return false; }
  },
  // 背景动效开关：先落盘再现场生效；页面以这条回话为准（写不进盘也如实说回去）
  setArt: async (o) => {
    const r = writeUI({ art: !!(o && o.on) });
    CFG.art = !!(r.ui && r.ui.art);
    try { await applyArtLive(CFG.art); } catch (e) { console.log('[art] 无法切换：', e.message); }
    return { ok: r.ok, art: CFG.art, error: r.error || '' };
  },
  // 配色方案落盘：非法值回 native，写 ui.json 再刷 CFG，回话以真实落盘值为准
  setScheme: (o) => {
    const want = (o && typeof o.scheme === 'string') ? o.scheme : '';
    const val = VALID_SCHEMES.indexOf(want) >= 0 ? want : 'native';
    const r = writeUI({ scheme: val });
    CFG.scheme = (r.ui && VALID_SCHEMES.indexOf(r.ui.scheme) >= 0) ? r.ui.scheme : val;
    return { ok: r.ok, scheme: CFG.scheme, error: (r && r.error) || '' };
  },
  pickDir: async (opts) => {
    const r = await dialog.showOpenDialog(win, {
      title: (opts && opts.title) || '选择目录', properties: ['openDirectory', 'createDirectory'],
      defaultPath: (opts && opts.defaultPath) || undefined,
    });
    return r.canceled ? null : r.filePaths[0];
  },
  // 在资源管理器里选中一个文件（页面导出东西之后用）。
  // 只准打开 BASE 之下产出的文件：别把它当通用 openPath，那等于给页面一条任意路径的通道。
  revealPath: (p) => {
    if (typeof p !== 'string' || !p.trim()) return { error: '没给路径' };
    const full = path.resolve(p);
    const root = path.resolve(BASE);
    if (full !== root && !full.startsWith(root + path.sep)) return { error: '不在本程序目录里' };
    if (!fs.existsSync(full)) return { error: '这个文件已经不在盘上了' };
    try {
      if (fs.statSync(full).isDirectory()) { shell.openPath(full); return { ok: true, mode: 'folder' }; }
      shell.showItemInFolder(full);
      return { ok: true, mode: 'select' };
    } catch (e) { return { error: String((e && e.message) || e) }; }
  },
  info: () => ({
    app: APP.id, title: WIN_TITLE,
    mode: CFG.mode, barH: CFG.barH, port: CFG.port, url: CFG.url,
    art: CFG.art, vt: CFG.vt, scheme: CFG.scheme,
    base: BASE, webRoot: WEB_ROOT, electron: process.versions.electron, chrome: process.versions.chrome,
    // GPU 特性表（chrome://gpu 的同一份）：排查「动效卡」先看这里，别猜
    gpu: (() => { try { return app.getGPUFeatureStatus(); } catch (e) { return null; } })(),
  }),
};

if (ipcMain) ipcMain.handle('host:win', (e, op, arg) => {
  // 只有当前主窗口的 webContents 能发 IPC（调研：GitHub Desktop 的 trusted sender 注册表）
  if (!win || win.isDestroyed() || !e || e.sender !== win.webContents) {
    throw new Error('拒绝：不是主窗口发来的请求');
  }
  const f = Object.prototype.hasOwnProperty.call(ops, op) ? ops[op] : null;
  if (typeof f !== 'function') throw new Error('未知窗口操作：' + op);
  return f(arg);
});

/* ---------- 生命周期 ---------- */
if (!app) {
  listen((port) => {
    const homeUrl = 'http://127.0.0.1:' + port + (ROUTES.home().url === '/' ? '/' : ROUTES.home().url);
    console.log('[hollow-' + APP.id + '] 没有 Electron 运行时，只起静态服务：' +
      homeUrl + '  （npm start 才是带窗口的跑法）');
  });
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    // 第二个实例可能在窗口还没建好时就按下了（那时 win 还是 null）——先记下，建好再聚焦
    if (!win) { pendingFocus = true; return; }
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  if (CFG.debugPort) app.commandLine.appendSwitch('remote-debugging-port', String(CFG.debugPort));
  app.commandLine.appendSwitch('disable-features', 'Translate');
  // 跨文档 View Transition（普通 <a>/location.href 跳转的交叉淡入）在这代 Chromium 里默认是关的：
  // 两页都写了 @view-transition { navigation: auto }，pageswap/pagereveal 依然一次都不触发。
  // 先读后合并，别覆盖已有的 enable-features。
  if (CFG.vt) {
    const feat = 'ViewTransitionOnNavigation';
    const cur = app.commandLine.getSwitchValue('enable-features') || '';
    if (!cur.split(',').includes(feat)) {
      app.commandLine.appendSwitch('enable-features', cur ? cur + ',' + feat : feat);
    }
  }

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    lockPermissions(session.defaultSession);
    // 静态服务器已经自带字体长缓存；这里再兜一层，给「将来换后端」留同一个口径。
    try {
      session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
        if (!LONG_CACHE.test(details.url)) return cb({});
        const h = Object.assign({}, details.responseHeaders);
        for (const k of Object.keys(h)) if (/^cache-control$/i.test(k)) delete h[k];
        h['Cache-Control'] = ['public, max-age=604800, immutable'];
        cb({ responseHeaders: h });
      });
    } catch (e) { console.log('字体缓存改写失败：', e.message); }
    await createWindow();
    listen((port) => {
      if (!port) { showFatal('本地静态服务起不来，端口可能被占用。'); return; }
      if (port !== CFG.port) CFG.url = 'http://127.0.0.1:' + port + '/';
      const home = ROUTES.home();
      const homeUrl = CFG.url.replace(/\/$/, '') + (home.url === '/' ? '/' : home.url);
      // splash 只停极短一瞬：它是给用户看“程序在运行”的，不是流程里的必经站点。
      setTimeout(() => { if (win) win.loadURL(homeUrl); }, 260);
      console.log('[hollow-' + APP.id + '] 模式=' + CFG.mode + ' 端口=' + port +
        ' 艺术层=' + (CFG.art ? 'on' : 'off') + ' 转场=' + (CFG.vt ? 'on' : 'off') +
        ' Electron=' + process.versions.electron + ' Chromium=' + process.versions.chrome +
        ' 目录=' + BASE + ' 日志=' + LOG_FILE);
    });
  });

  app.on('window-all-closed', () => {
    isShuttingDown = true;
    try { server.close(); } catch (e) { }
    app.quit();
  });
}
