#!/usr/bin/env node
/* ===== hollow-app / scripts/check.js =====
   静态自检门，全绿才算改完：

     1) 页面门：两套程序（web/ 与 example/web/）的页面结构标签配平、禁止内联 <script>
        （CSP 是 script-src 'self'，内联脚本根本不会执行）、所有 .js 能按 node --check 口径解析。
     1b) 作用域门：函数内声明只活在自己的块里——被别处当回调引用却在更深层声明，跑起来必然
        ReferenceError，而且整块初始化会被跳掉。带自检样本，门自己失灵也会响。
     2) token 门：CSS 里 var(--x) 若没有回退值，--x 必须真的在某处定义过。
     3) 死选择门：注入层（chrome/）的每条选择器引用的 class/id/data-*，
        必须在页面 DOM 或注入脚本里真实存在。

   用法：npm run check     （退出码非 0 = 有门没过） */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const P = (...a) => path.join(ROOT, ...a);
const WEB_ROOTS = [P('web'), P('example', 'web')];
const fail = [];

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.profile' || e.name === 'dist' || e.name === 'logs' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.some((x) => p.endsWith(x))) out.push(p);
  }
  return out;
}
const WEB_ROOTS_REAL = WEB_ROOTS.filter((r) => fs.existsSync(r));
const webFiles = (exts) => WEB_ROOTS_REAL.flatMap((r) => walk(r, exts));
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

/* ---------- 门 1：页面与脚本可解析 ---------- */
const STRUCT = ['section', 'div', 'table', 'tbody', 'thead', 'details', 'header', 'main', 'nav', 'dl', 'ul', 'ol', 'form', 'p'];
for (const f of webFiles(['.html'])) {
  const src = fs.readFileSync(f, 'utf8');
  let m, i = 0;
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
  while ((m = re.exec(src))) {
    i++;
    if (m[1].trim()) fail.push('门1 内联脚本 ' + rel(f) + ' 第 ' + i + ' 块：CSP 是 script-src \'self\'，内联脚本不会执行');
    try { new vm.Script(m[1], { filename: rel(f) + '#' + i }); }
    catch (e) { fail.push('门1 语法 ' + rel(f) + ' 内联块 ' + i + '：' + e.message); }
  }
  for (const t of STRUCT) {
    const open = (src.match(new RegExp('<' + t + '(\\s|>)', 'g')) || []).length;
    const close = (src.match(new RegExp('</' + t + '>', 'g')) || []).length;
    if (open !== close) fail.push('门1 标签不配平 ' + rel(f) + ' <' + t + '>：' + open + ' 开 / ' + close + ' 闭');
  }
}
const ALL_JS = [...webFiles(['.js']), ...walk(P('host'), ['.js']), ...walk(P('chrome'), ['.js']), ...walk(P('scripts'), ['.js'])];
for (const f of ALL_JS) {
  try { new vm.Script(fs.readFileSync(f, 'utf8'), { filename: rel(f) }); }
  catch (e) { fail.push('门1 语法 ' + rel(f) + '：' + e.message); }
}
console.log('门1 页面与脚本：已查 ' + webFiles(['.html']).length + ' 页（shell + example）+ ' + ALL_JS.length + ' 个脚本');

/* ---------- 门 1b：脚本作用域（从 hub 搬来的闸门） ---------- */
/* 把注释与字符串遮成空格（长度与换行保持不变），剩下的花括号计数才是真作用域。 */
function jsMaskCode(src) {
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
/* 引用了「只在更里一层作用域声明」的文件内函数的那些点（= 跑起来必然 ReferenceError）。 */
function scopeViolations(src) {
  const m = jsMaskCode(src);
  const depthAt = []; const lineAt = [];
  let depth = 0, line = 1;
  for (let k = 0; k < m.length; k++) {
    const c = m[k];
    depthAt[k] = depth; lineAt[k] = line;
    if (c === '{') depth++;
    else if (c === '}') { if (depth > 0) depth--; }
    else if (c === '\n') line++;
  }
  const decls = {};
  for (const mt of m.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)) {
    const k = mt.index;
    (decls[mt[1]] = decls[mt[1]] || []).push({ d: depthAt[k], l: lineAt[k] });
  }
  const refRes = [
    /\baddEventListener\(\s*['"]?[A-Za-z]+['"]?\s*,\s*([A-Za-z_$][\w$]*)\s*\)/g,
    /\.(?:onclick|onchange|oninput|onsubmit)\s*=\s*([A-Za-z_$][\w$]*)\s*[;,)\n]/g,
    /\bsetTimeout\(\s*([A-Za-z_$][\w$]*)\s*,/g
  ];
  const bad = [];
  /* 引用点要在原文上找：遮罩会把事件名抹成空格，在遮罩文本上匹配等于一条都匹配不到。 */
  refRes.forEach((re) => {
    for (const mt of src.matchAll(re)) {
      const ds = decls[mt[1]];
      if (!ds) continue;
      const k = mt.index;
      const minD = ds.reduce((a, x) => (x.d < a.d ? x : a), ds[0]);
      if (minD.d > depthAt[k]) bad.push({ name: mt[1], refLine: lineAt[k], refDepth: depthAt[k], declLine: minD.l, declDepth: minD.d });
    }
  });
  return bad;
}
/* 自检样本：外层 addEventListener 引用了内层才声明的函数，闸门必须抓得到。 */
const scopeSelf = scopeViolations("addEventListener('x', inner); function outer(){ function inner(){ } }");
if (!scopeSelf.length) fail.push('门1b 作用域闸门自检失灵：样本应当被抓到却放行了');
const scoped = [...webFiles(['.js']), ...walk(P('host'), ['.js']), ...walk(P('chrome'), ['.js'])];
let scopeChecked = 0;
for (const f of scoped) {
  const src = fs.readFileSync(f, 'utf8');
  scopeChecked++;
  for (const v of scopeViolations(src)) {
    fail.push('门1b 作用域 ' + rel(f) + ' 第 ' + v.refLine + ' 行引用了 ' + v.name +
      '（第 ' + v.declLine + ' 行声明在更深一层，引用处会 ReferenceError）');
  }
}
console.log('门1b 脚本作用域：已查 ' + scopeChecked + ' 个脚本（含自检样本）');

/* ---------- 收集「真实存在的类/ id」 ---------- */
/* 来源：页面 DOM、页面脚本里拼的 class、注入层脚本里拼的 DOM。 */
const alive = new Set();
const addNames = (s) => {
  for (const m of String(s).matchAll(/(?:class|className|id)\s*[=:]\s*["'`]([^"'`]*)["'`]/g)) {
    for (const t of m[1].split(/[\s,]+/)) if (t) alive.add(t.replace(/^#/, ''));
  }
  /* 模板字符串与 querySelector/classList 里裸写的名字 */
  for (const m of String(s).matchAll(/(?:querySelector(?:All)?|closest|matches|classList\.(?:add|remove|toggle|contains))\s*\(\s*['"`]([^'"`]+)['"`]/g)) {
    for (const t of m[1].match(/[.#]?[A-Za-z][\w-]*/g) || []) alive.add(t.replace(/^[.#]/, ''));
  }
  for (const m of String(s).matchAll(/class\s*=\s*\\?["'`][^"'`]*\\\$\{[^}]*\}[^"'`]*/g)) alive.add(m[0]);
};
for (const f of webFiles(['.html', '.js'])) addNames(fs.readFileSync(f, 'utf8'));
for (const f of [...walk(P('chrome'), ['.js']), ...walk(P('host'), ['.js'])]) addNames(fs.readFileSync(f, 'utf8'));
/* 组件层定义的类必须算「活着」——但只取 web 下的 CSS：
   注入层自己写的类名不能自证存在，否则死选择器永远查不出来。 */
for (const f of webFiles(['.css'])) {
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/\.([A-Za-z][\w-]*)/g)) alive.add(m[1]);
}

/* ---------- 门 2：var() 有定义或有回退 ---------- */
const defined = new Set();
for (const f of walk(ROOT, ['.css'])) {
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) defined.add(m[1]);
}
for (const f of [...webFiles(['.js']), ...walk(P('chrome'), ['.js']), ...walk(P('host'), ['.js'])]) {
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/setProperty\(\s*['"`](--[A-Za-z0-9-]+)/g)) defined.add(m[1]);
}
let vchecked = 0;
for (const f of walk(ROOT, ['.css'])) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/var\(\s*(--[A-Za-z0-9-]+)\s*(\)?)/g)) {
    if (m[2] !== ')') continue;                      // 有回退值，放行
    vchecked++;
    if (!defined.has(m[1])) fail.push('门2 未定义 token ' + m[1] + ' ← ' + rel(f) + '（且没写回退值）');
  }
}
console.log('门2 token：已查 ' + vchecked + ' 处无回退的 var()');

/* ---------- 门 3：注入层死选择器 ---------- */
const IGNORE = /^(root|before|after|first-line|first-letter|selection|placeholder|view-transition-[a-z]+)$/;
/* data-* 属性：CSS 侧写 kebab（data-hollow-mode），JS 侧写 camel（dataset.hollowMode）。 */
const camel = (s) => s.replace(/-([a-z0-9])/g, (m, c) => c.toUpperCase());
const dataAttrs = new Set();
for (const f of [...webFiles(['.js', '.html']), ...walk(P('chrome'), ['.js']), ...walk(P('host'), ['.js'])]) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/dataset\.([A-Za-z0-9]+)/g)) dataAttrs.add(camel(m[1]));
  for (const m of src.matchAll(/setAttribute\(\s*['"]data-([A-Za-z0-9-]+)/g)) dataAttrs.add(camel(m[1]));
  /* 页面 HTML 里直接写的静态属性也算「有人写」——逃生口类钩子（如 data-tilt）常是这么用的。 */
  if (f.endsWith('.html')) {
    for (const m of src.matchAll(/<[a-zA-Z][^>]*?\bdata-([a-z0-9-]+)/g)) dataAttrs.add(camel(m[1]));
  }
}
let schecked = 0;
for (const f of [...walk(P('chrome'), ['.css'])]) {
  const src = fs.readFileSync(f, 'utf8').replace(/\/\*[^]*?\*\//g, '');
  const blocks = src.match(/[^{}]+\{/g) || [];
  for (const b of blocks) {
    const sel = b.slice(0, -1).trim();
    if (!sel || /^@/.test(sel)) continue;
    schecked++;
    for (const m of sel.matchAll(/[.#]([A-Za-z][\w-]*)/g)) {
      const name = m[1];
      if (IGNORE.test(name)) continue;
      if (!alive.has(name)) fail.push('门3 死选择器 ' + rel(f) + '：' + m[0] + ' 在页面与注入脚本里都不存在（选择器「' + sel.slice(0, 70) + '」）');
    }
    for (const m of sel.matchAll(/\[\s*data-([A-Za-z0-9-]+)/g)) {
      if (!dataAttrs.has(camel(m[1]))) {
        fail.push('门3 死属性选择器 ' + rel(f) + '：[data-' + m[1] + '] 没有任何脚本写过（应为 dataset.' + camel(m[1]) + ' 或 setAttribute("data-' + m[1] + '")）');
      }
    }
  }
}
console.log('门3 注入层：已查 ' + schecked + ' 条选择器，页面侧类/id ' + alive.size + ' 个，data-* 写入 ' + dataAttrs.size + ' 个');

if (fail.length) {
  console.log('\n✗ 共 ' + fail.length + ' 处问题：');
  for (const x of [...new Set(fail)]) console.log('  ' + x);
  process.exit(1);
}
console.log('\n✓ 静态门全过');
