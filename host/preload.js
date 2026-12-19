// ===== hollow-app / host/preload.js =====
// 只开一条极窄的通道给页面：window.HollowHost。
// 为什么不直接开 nodeIntegration：这页是本地服务发的，将来仍可能被手机/别的机器访问，
// 页面里任何一段文案变成可执行内容时，nodeIntegration 就是本机代码执行权限。
'use strict';

const { contextBridge, ipcRenderer, webFrame } = require('electron');
const path = require('path');
const fs = require('fs');

/* ===== 艺术层早班车 =====
 * 跨文档 View Transition 的新页快照拍在 load 那一刻；主进程的 dom-ready 实测
 * 要等到 load 前后才发，那时再挂 #art-bg 就已经错过快照，背景会在淡入结束后
 * 才出现（切页看着像刷新了一下）。
 * preload 在文档创建时就在场，所以样式和 art.js 从这里直接递进主世界：
 * <html> 一出现就挂（远早于 load），快照里环境层齐全。
 * 重复执行安全：art.js 自带 __artBooted 闸门，#hollow-art-css 负责样式去重；
 * 主进程那条注入路径保留为兜底。
 * HOLLOW_ART=0 时主进程不带这个参数，这里整段不跑。 */
(function artEarlyBoot() {
  if (!process.argv.includes('--hollow-art=1')) return;
  if (process.env.HOLLOW_EARLY_ART === '0') return;
  try {
    if (!/^https?:$/.test(location.protocol)) return;   // splash / 错误页是 data: URL
    const dir = path.join(__dirname, '..', 'chrome', 'art');
    // 清单与主进程 ART_CSS 同一份、同一顺序（10→20→27→30）。
    // 逐张过滤存在性：这份清单少一个文件就整段抛错，页面会**完全没皮肤**而不是缺一层。
    const css = ['10-tokens.css', '20-surface.css', '27-contrast.css', '30-motion.css']
      .filter((f) => fs.existsSync(path.join(dir, f)))
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
    const js = fs.readFileSync(path.join(dir, 'art.js'), 'utf8');
    const boot = '(function(){' +
      'window.__hollowArtEarly=(window.__hollowArtEarly||0)+1;' +
      'window.__hollowArtAt=Math.round(performance.now());' +
      'if(!document.getElementById("hollow-art-css")){' +
      'var s=document.createElement("style");s.id="hollow-art-css";' +
      's.textContent=' + JSON.stringify(css) + ';' +
      '(document.head||document.documentElement).appendChild(s);}' +
      js + '})();';
    (function waitRoot() {
      // 等 <html> 而不是 <body>：快照在 pagereveal 拍，实测等 body 会和它踩线。
      if (document.documentElement) {
        try { webFrame.executeJavaScript(boot); } catch (e) { }
      } else {
        setTimeout(waitRoot, 0);
      }
    })();
  } catch (e) { }
})();

/* ===== 转场回退（HOLLOW_VT=0 / HOLLOW_ART=0） =====
 * ViewTransitionOnNavigation 在这版 Chromium 里可能已经默认开启：主进程不再加
 * enable-features 也拦不住。所以回退必须从文档侧否掉（@view-transition 是文档级 opt-in，
 * 旧文档说了算）。!important 用来压过页面样式里后加载的 auto；放在文档最前面，快照前一定生效。 */
(function vtOptOut() {
  const artOn = process.argv.includes('--hollow-art=1');
  const vtOn = process.argv.includes('--hollow-vt=1');
  if (artOn && vtOn) return;
  try {
    if (!/^https?:$/.test(location.protocol)) return;
    const s = document.createElement('style');
    s.id = 'hollow-vt-off';
    s.textContent = '@view-transition { navigation: none !important; }';
    (function waitHead() {
      if (document.head) document.head.appendChild(s);
      else if (document.documentElement) document.documentElement.appendChild(s);
      else setTimeout(waitHead, 0);
    })();
  } catch (e) { }
})();

contextBridge.exposeInMainWorld('HollowHost', {
  // 宿主身份：注入脚本靠它判断「现在在 Electron 里」，普通浏览器里那套自绘栏绝不出现
  isHost: true,
  // 两个回退开关的主进程结论（argv 是只读数组，不会把额外参数漏进页面）：
  // art=false 时注入层整套停用，vt=false 时连页内转场也停。
  art: process.argv.includes('--hollow-art=1'),
  vt: process.argv.includes('--hollow-vt=1'),
  invoke(op, arg) {
    const ALLOWED = ['minimize', 'maximize', 'unmaximize', 'toggleMaximize', 'close',
                     'isMaximized', 'bounds', 'workArea', 'setOverlay', 'pickDir', 'info',
                     'revealPath'];
    if (!ALLOWED.includes(op)) return Promise.reject(new Error('HollowHost 不认的操作：' + op));
    /* Electron 会把主进程抛的错包成「Error invoking remote method 'host:win': Error: …」，
       那层壳带内部通道名，不该走进界面；出口剥掉，只留主进程写的那句话。 */
    return ipcRenderer.invoke('host:win', op, arg).catch((e) => {
      throw new Error(String((e && e.message) || e)
        .replace(/^Error invoking remote method '[^']*':\s*(?:Error:\s*)?/, ''));
    });
  },
  // 最大化状态变化要推给页面（按钮图标得跟着换），主进程那边是事件、这边只留一个订阅口
  onMaxChanged(fn) {
    const h = (e, on) => { try { fn(!!on); } catch (err) { } };
    ipcRenderer.on('host:max', h);
    return () => ipcRenderer.removeListener('host:max', h);
  },
  // 宿主 → 页面的通用推送口（ch 分流；页面按频道订阅，不理解就忽略）
  onPush(ch, fn) {
    const h = (e, msg) => {
      if (!msg || (ch && msg.ch !== ch)) return;
      try { fn(msg.payload, msg.ch, msg.at); } catch (err) { }
    };
    ipcRenderer.on('host:push', h);
    return () => ipcRenderer.removeListener('host:push', h);
  },
});
