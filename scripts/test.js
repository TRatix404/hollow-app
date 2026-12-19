#!/usr/bin/env node
/* ===== hollow-app / scripts/test.js —— 门 5：结构 / 卫生自检 =====
   与 check.js（门 1~3）和 pixcheck.js（门 4 像素）并列，专管「改多了会不会散架」：

     A) 两套程序（shell / example）的路由表是页面清单的唯一来源：
        磁盘页面 == 路由表、HTML 无手抄导航、脚本加载顺序齐全、nav.js 规则。
     B) 平台/示例分层：shell 页面只引用根 web/ 里真实存在的共享资产（删掉 example/ 照常跑）。
     C) 配置与边界：app.json 合法、preload 白名单与主进程 ops 键逐项一致、
        pack.ps1 保持 UTF-8 BOM 且带 -App 参数、pixcheck 从路由表取页面。
     D) 作用域闸门（与 check.js 门 1b 同源）在这里对注入脚本/页面脚本再跑一遍。

   用法：npm run test     （退出码非 0 = 有断言没过）
   依赖：只有 Node 自带的 fs/path。无 npm 包。 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const P = (...a) => path.join(ROOT, ...a);
const HR_CORE = require(P('web', 'assets', 'hollow-routes.js'));
const APPS = [
  { id: 'shell', dir: ROOT, label: 'shell' },
  { id: 'example', dir: P('example'), label: 'example' }
];
const sharedWeb = P('web');

let pass = 0;
const bad = [];
function ok(cond, label) { if (cond) pass++; else bad.push(label); }
function eq(a, b, label) {
  const ja = JSON.stringify(a), jb = JSON.stringify(b);
  ok(ja === jb, label + '（得到 ' + ja + '，要 ' + jb + '）');
}
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
function must(file) {
  if (!fs.existsSync(file)) { bad.push('缺文件：' + rel(file)); return ''; }
  return fs.readFileSync(file, 'utf8');
}

/* ============================ A · 路由单源 ============================ */
for (const app of APPS) {
  const webDir = path.join(app.dir, 'web');
  const defsFile = path.join(webDir, 'assets', 'app-routes.js');
  const defs = require(defsFile);
  const HR = HR_CORE.create(defs);
  const htmls = fs.existsSync(webDir)
    ? fs.readdirSync(webDir).filter((f) => f.endsWith('.html')).sort()
    : [];
  const routes = HR.routes;
  const ids = routes.map((r) => r.id), urls = routes.map((r) => r.url);

  ok(routes.length > 0, app.id + ' 路由表为空');
  eq(new Set(ids).size, ids.length, app.id + ' 路由表有重复 id');
  eq(new Set(urls).size, urls.length, app.id + ' 路由表有重复 url');
  ok(routes.filter((r) => r.home).length === 1, app.id + ' 路由表必须恰好一行标 home');
  const presentRoutes = routes.filter((r) => fs.existsSync(path.join(webDir, r.html)));
  for (const r of routes) {
    const onDisk = fs.existsSync(path.join(webDir, r.html));
    if (!onDisk) ok(r.optional === true, app.id + ' 路由 ' + r.id + ' 指向的 ' + r.html + ' 不在盘上');
    ok(r.url === '/' || r.url === '/' + String(r.html).replace(/\.html?$/i, ''),
      app.id + ' 路由 ' + r.id + ' 的 url 与 html 对不上');
  }
  eq(htmls, presentRoutes.map((r) => r.html).sort(), app.id + ' web/ 下的页面与路由表不是同一批');

  eq(HR.page('/no-such-page').id, HR.home().id, app.id + ' 认不出的地址应兜到 home');
  eq(HR.page('/' + HR.home().html).id, HR.home().id, app.id + ' file:// 直开文件名也要认得');
  eq(Object.keys(HR.memTables().URL_OF).sort(), [...ids].sort(), app.id + ' 程序记忆表与路由表不同源');
  eq(HR.gatePages(), routes.filter((r) => r.gate).map((r) => r.url), app.id + ' 门4 页面清单与路由表不同源');

  /* 加一页只改表：模拟追加一条后，导航/工具簇/记忆/门4 都会跟着变 */
  const probe = { id: 'probe', url: '/probe', html: 'probe.html', nav: '探针', name: '探针页', gate: true };
  const HR2 = HR_CORE.create({ routes: [...routes, probe] });
  ok(HR2.navItems('/probe').some((i) => i.on && i.id === 'probe'), app.id + ' 加一行路由后新页没被点亮');
  ok(HR2.gatePages().indexOf('/probe') >= 0, app.id + ' 加一行路由后没进门4');
  eq(HR2.memTables().NAME_OF.probe, '探针页', app.id + ' 加一行路由后没进程序记忆');

  const hasNavDefs = routes.some((r) => r.nav) || routes.some((r) => r.tool);
  for (const r of routes) {
    const f = path.join(webDir, r.html);
    if (!fs.existsSync(f)) continue;
    const src = fs.readFileSync(f, 'utf8');
    ok(!/data-nav="/.test(src), app.id + '/' + r.html + ' 里还手抄着导航链接');
    const ia = src.indexOf('/assets/app-routes.js');
    const ih = src.indexOf('/assets/hollow-routes.js');
    const ib = src.indexOf('/assets/hollow-boot.js');
    ok(ia >= 0 && ih >= 0, app.id + '/' + r.html + ' 没加载路由脚本');
    ok(ia >= 0 && ih > ia, app.id + '/' + r.html + ' 路由声明必须先于 hollow-routes.js');
    ok(ib > ih, app.id + '/' + r.html + ' hollow-boot.js 必须在路由脚本之后');
    const hasNav = /<script src="\/assets\/pages\/nav\.js"><\/script>/.test(src);
    const bare = r.bare === true;
    if (hasNavDefs) ok(hasNav === !bare, app.id + '/' + r.html + (bare ? ' 标了 bare 却仍挂着 nav.js' : ' 没挂 nav.js'));
    if (!bare) ok(/<nav class="branchnav pseg"/.test(src), app.id + '/' + r.html + ' 缺少顶栏导航容器');
  }

  /* app.json 元数据与目录身份一致 */
  const metaFile = path.join(app.dir, 'app.json');
  let meta = null;
  try { meta = JSON.parse(must(metaFile)); } catch (e) { bad.push(app.id + ' app.json 不是合法 JSON'); }
  if (meta) {
    eq(meta.id, app.id, app.id + ' app.json 的 id 与目录不一致');
    ok(meta.name && meta.title && meta.appId, app.id + ' app.json 缺 name/title/appId');
  }
}

/* 平台文件位置：路由核心只在根 web/assets；pw-state 不再自带页名登记表 */
const state = must(P('web', 'assets', 'pw-state.js'));
ok(state.includes('HollowRoutes'), 'pw-state.js 没从 HollowRoutes 取页面清单');
ok(!/URL_OF\s*=\s*\{/.test(state) && !/NAME_OF\s*=\s*\{/.test(state), 'pw-state.js 又长出了手写页名登记表');
ok(!/['"]\/(gallery|motion|themes|settings|blank)['"]/.test(state), 'pw-state.js 里还写着具体页地址');
const nav = must(P('web', 'assets', 'pages', 'nav.js'));
ok(nav.includes('HollowRoutes') && nav.includes('navItems') && nav.includes('toolItems'), 'nav.js 应从路由表生成导航与工具簇');
ok(!/data-nav="\//.test(nav), 'nav.js 不该写死导航项');
ok(nav.includes('optional'), 'nav.js 应先探测 optional 页面再决定是否画入口');
ok(/aria-current/.test(nav), 'nav.js 当前页药丸应标 aria-current="page"');
ok(/PW\.navify/.test(must(P('web', 'assets', 'hollow-boot.js'))), 'hollow-boot.js 应暴露 PW.navify 供异步导航补键盘可达');

/* 设置页是工具页：不占药丸、有顶栏齿轮入口 */
const ex = APPS[1];
const EX = HR_CORE.create(require(path.join(ex.dir, 'web', 'assets', 'app-routes.js')));
eq(EX.navItems('/settings').filter((i) => i.on).map((i) => i.id), [], '设置页不该占分支导航药丸');
eq(EX.toolItems('/settings').map((i) => i.id), ['settings'], '右上角工具簇没列出设置');
ok(EX.toolItems('/settings')[0].on, '在设置页上工具钮应点亮');
ok(EX.navItems('/gallery').filter((i) => i.on).map((i) => i.id).join() === 'gallery', '导航应只亮当前页');

/* ============================ B · shell 只依赖共享资产 ============================ */
for (const f of fs.readdirSync(webDirOf(APPS[0])).filter((x) => x.endsWith('.html'))) {
  const src = fs.readFileSync(path.join(webDirOf(APPS[0]), f), 'utf8');
  const refs = [...src.matchAll(/(?:src|href)="(\/assets\/[^"#?]+)"/g)].map((m) => m[1]);
  for (const r of refs) {
    ok(fs.existsSync(path.join(sharedWeb, r.replace(/^\//, ''))), 'shell 页面引用的 ' + r + ' 不在根 web/（共享资产）里');
  }
}
function webDirOf(app) { return path.join(app.dir, 'web'); }
ok(!fs.existsSync(path.join(webDirOf(APPS[0]), 'assets', 'hollow-samples.js')),
  'shell 的 web/assets 里不应有样例层 hollow-samples.js');
ok(!fs.existsSync(path.join(webDirOf(APPS[0]), 'gallery.html')),
  'shell 的 web/ 里不应有样例页 gallery.html');

/* ============================ C · 边界与脚本卫生 ============================ */
/* preload 白名单 == 主进程 ops 键（少一个 = 页面调不到；多一个 = 放行幽灵操作） */
const mainSrc = must(P('host', 'main.js'));
const preloadSrc = must(P('host', 'preload.js'));
const opsSlice = (() => {
  const i = mainSrc.indexOf('const ops = {');
  if (i < 0) return '';
  let depth = 0, j = mainSrc.indexOf('{', i);
  for (let k = j; k < mainSrc.length; k++) {
    if (mainSrc[k] === '{') depth++;
    else if (mainSrc[k] === '}') { depth--; if (!depth) return mainSrc.slice(j, k + 1); }
  }
  return '';
})();
const mainOps = [...opsSlice.matchAll(/^  ([A-Za-z0-9_]+):/gm)].map((m) => m[1]).sort();
const allowM = preloadSrc.match(/const ALLOWED = \[([\s\S]*?)\];/);
const preloadAllowed = allowM ? [...allowM[1].matchAll(/'([A-Za-z0-9_]+)'/g)].map((m) => m[1]).sort() : [];
ok(mainOps.length >= 10, '主进程 ops 解析失败（主进程结构变了要更新这道门）');
eq(preloadAllowed, mainOps, 'preload ALLOWED 与主进程 ops 键不一致');
ok(preloadSrc.includes("'setArt'") && preloadSrc.includes("'setScheme'"), 'preload 白名单缺少设置类操作');
ok(/host:win/.test(mainSrc) && /e\.sender !== win\.webContents/.test(mainSrc), '主进程 IPC 没校验 sender 是否来自主窗口');
ok(/setPermissionRequestHandler/.test(mainSrc), '主进程没安装权限请求闸');
ok(/will-navigate/.test(mainSrc) && /will-attach-webview/.test(mainSrc), '主进程缺导航/webview 边界');

/* pack.ps1：BOM 规则与 -App 参数 */
const packFile = P('scripts', 'pack.ps1');
if (fs.existsSync(packFile)) {
  const buf = fs.readFileSync(packFile);
  const bom = buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF;
  const packSrc = buf.toString('utf8');
  ok(bom, 'pack.ps1 必须是 UTF-8 带 BOM（PowerShell 5.1 读到中文注释会吞引号）');
  ok(/\[string\]\$App/.test(packSrc), 'pack.ps1 缺少 -App（shell / example）');
} else {
  bad.push('缺文件：scripts/pack.ps1');
}

/* pixcheck 从路由表取默认页面与方案，不再写死页名 */
const pixSrc = must(P('scripts', 'pixcheck.js'));
ok(pixSrc.includes('hollow-routes.js') && pixSrc.includes('gatePages') && pixSrc.includes('app-routes.js'),
  'pixcheck.js 还没从各程序路由表取页面');
ok(!/'native,everforest,rosepine/.test(pixSrc), 'pixcheck.js 仍写死方案清单');
ok(/restorePrefs/.test(pixSrc) && /hollow\.appearance/.test(pixSrc), 'pixcheck.js 应在扫描后恢复配色与明暗偏好');

/* 设置页真的接了现场开关（PW.ui.setArt）与程序记忆键 hollow.* */
const settingsJs = must(P('example', 'web', 'assets', 'pages', 'settings.js'));
ok(/PW\.ui\.setArt/.test(settingsJs), '设置页没有调用 PW.ui.setArt');
ok(!/ps\.\(ui\|scheme\|appearance\)/.test(settingsJs), '设置页还在读历史的 ps.* 记忆键');

/* shell 的导航与设置页同样从路由表来，开关也接平台层 */
const SH = HR_CORE.create(require(path.join(APPS[0].dir, 'web', 'assets', 'app-routes.js')));
ok(SH.home().id === 'blank' && SH.home().url === '/', 'shell 首页应为 / 空白页');
ok(SH.routes.some((r) => r.id === 'example' && r.optional === true), 'shell 范例页应标记 optional，删页后入口自动隐藏');
ok(SH.navItems('/example').some((i) => i.on && i.optional === true), 'shell 范例页应点亮导航并保留 optional 标记');
eq(SH.navItems('/').filter((i) => i.on).map((i) => i.id), ['blank'], 'shell 空白首页应点亮导航');
eq(SH.toolItems('/settings').map((i) => i.id), ['settings'], 'shell 设置页应从右上角进入');
const shellSettingsJs = must(P('web', 'assets', 'pages', 'settings.js'));
ok(/PW\.ui\.setArt/.test(shellSettingsJs), 'shell 设置页没有调用 PW.ui.setArt');
const shellExampleFile = P('web', 'example.html');
if (fs.existsSync(shellExampleFile)) {
  const shellExampleHtml = fs.readFileSync(shellExampleFile, 'utf8');
  ok(/data-page="controls"/.test(shellExampleHtml) && /class="demo-work pwork"/.test(shellExampleHtml) &&
     /id="demoDrawer"/.test(shellExampleHtml), 'shell 范例页应集中控件、工作台与抽屉样例');
}
const layoutJs = must(P('web', 'assets', 'pw-layout.js'));
ok(/PW\.tabs/.test(layoutJs) && /PW\.workbench/.test(layoutJs) && /PW\.drawer/.test(layoutJs) && /PW\.menus/.test(layoutJs),
  '版式原语缺少 tabs/workbench/drawer/menus');
ok(/pw-swap-out/.test(layoutJs) && /pw-swap-in/.test(layoutJs), '页签切换应走先退场再入场的双向动画');
const layoutCss = must(P('web', 'assets', 'pw-layout.css'));
ok(/\.pwork/.test(layoutCss) && /\.pdrawer/.test(layoutCss) && /\.ptable/.test(layoutCss) && /\.pdisclose/.test(layoutCss),
  '版式样式缺少工作台/抽屉/表格/展开样例');
ok(/\.pdfield \.psel\s*\{[^}]*width:\s*100%/.test(layoutCss), '抽屉表单里的下拉外层没有铺满 100%');
const compCss = must(P('web', 'assets', 'pw-components.css'));
ok(/\.pfield,\s*\.pselect\s*\{\s*box-sizing:\s*border-box/.test(compCss), '文本框与原生下拉应统一 border-box，避免 100% 宽加内边距越界');
const pageCss = must(P('web', 'assets', 'hollow-pages.css'));
ok(/\.cell \.box > \.psel/.test(pageCss), '陈列格里的自定义下拉外层没有铺满');
ok(/\.hollow-first body\.hollow > main/.test(pageCss) && /hollow\.appSeen/.test(must(P('web', 'assets', 'hollow-boot.js'))),
  '首次进入程序的交接动画缺失或会重复播放');
const artJs = must(P('chrome', 'art', 'art.js'));
ok(/classList\.contains\('tabpage'\)/.test(artJs) && /filter\(shown\)/.test(artJs),
  '跨页转场取区块时应跳过隐藏页并展开当前页子块');

/* 两份 art CSS 清单必须同源：主进程与 preload 都有 10/20/27 常驻、30 随动效 */
ok(/SKIN_CSS = \['10-tokens\.css', '20-surface\.css', '27-contrast\.css'\]/.test(mainSrc), '主进程 SKIN_CSS 清单变了');
ok(/SKIN_CSS\.concat\(\['30-motion\.css'\]\)/.test(mainSrc), '主进程没把 30-motion 拆成动效层');
ok(/'10-tokens\.css', '20-surface\.css', '27-contrast\.css'/.test(preloadSrc), 'preload 静态皮肤清单缺失');

/* ============================ D · 作用域闸门（独立实现再验） ============================ */
function maskCode(src) {
  let out = '', i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') { out += ' '; i++; } continue; }
    if (c === '/' && d === '*') {
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { out += src[i] === '\n' ? '\n' : ' '; i++; }
      out += '  '; i += 2; continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; out += ' '; i++;
      while (i < n && src[i] !== q) {
        if (src[i] === '\\') { out += '  '; i += 2; continue; }
        out += src[i] === '\n' ? '\n' : ' '; i++;
      }
      out += ' '; i++; continue;
    }
    out += c; i++;
  }
  return out;
}
function scopeIssues(src) {
  const m = maskCode(src);
  const depthAt = []; let depth = 0;
  for (let k = 0; k < m.length; k++) {
    depthAt[k] = depth;
    if (m[k] === '{') depth++;
    else if (m[k] === '}') { if (depth > 0) depth--; }
  }
  const decls = {};
  for (const mt of m.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)) {
    (decls[mt[1]] = decls[mt[1]] || []).push(depthAt[mt.index]);
  }
  const refs = [
    /\baddEventListener\(\s*['"]?[A-Za-z]+['"]?\s*,\s*([A-Za-z_$][\w$]*)\s*\)/g,
    /\.(?:onclick|onchange|oninput|onsubmit)\s*=\s*([A-Za-z_$][\w$]*)\s*[;,)\n]/g,
    /\bsetTimeout\(\s*([A-Za-z_$][\w$]*)\s*,/g
  ];
  const out = [];
  for (const re of refs) {
    for (const mt of src.matchAll(re)) {
      const ds = decls[mt[1]];
      if (!ds) continue;
      if (Math.min(...ds) > depthAt[mt.index]) out.push(mt[1]);
    }
  }
  return out;
}
ok(scopeIssues("addEventListener('x', inner); function outer(){ function inner(){} }").length === 1,
  '作用域闸门自检样本没被抓到');
const jsFiles = [];
function walkJs(d) {
  if (!fs.existsSync(d)) return;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walkJs(p); else if (p.endsWith('.js')) jsFiles.push(p);
  }
}
for (const app of APPS) walkJs(path.join(app.dir, 'web'));
walkJs(P('host')); walkJs(P('chrome'));
for (const f of jsFiles) {
  const badNames = scopeIssues(fs.readFileSync(f, 'utf8'));
  ok(badNames.length === 0, '作用域 ' + rel(f) + '：引用了更里层声明的 ' + badNames.join(', '));
}

/* ============================ 结果 ============================ */
if (bad.length) {
  console.log('✗ 门5 有 ' + bad.length + ' 条没过（通过 ' + pass + ' 条）：');
  for (const x of [...new Set(bad)]) console.log('  ' + x);
  process.exit(1);
}
console.log('✓ 门5 结构/卫生自检全过：' + pass + ' 条断言（shell + example）');
