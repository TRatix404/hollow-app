# 01 · 架构

仓库里有两个可执行程序，共用一套宿主、注入层与设计系统：

| 程序 | 目录 | 元数据 | 页面根 | 定位 |
| --- | --- | --- | --- | --- |
| **shell** | 仓库根 | `app.json` | `web/` | 空壳基底：空面板、空控件、空白页与设置四页，直接拿去当新项目基底 |
| **example** | `example/` | `example/app.json` | `example/web/` | 六页样例陈列台，可整目录删除 |

```
hollow-app/
├── app.json / example/app.json     程序元数据（id / name / title / appId）
├── host/
│   ├── main.js                     共享主进程：选程序、窗口、生命周期、IPC、静态服务器、日志
│   ├── preload.js                  界面偏好早班车、皮肤/极光早班车、window.HollowHost 通道
│   └── config.example.json         复制成 config.json 即可持久改配置
├── chrome/                         共享注入层（不改 web/ 的字节）
│   ├── chrome.css                  窗控、拖区、顶栏留白
│   ├── inject.js                   三颗灯 / overlay 配色 / 下拉逃逸 / 能力补全
│   └── art/                        10-tokens → 20-surface → 27-contrast（静态皮肤）→ 30-motion + art.js（动效）
├── web/                            shell 的页面根，同时是共享平台资产兜底根
│   ├── index.html / controls.html / blank.html / settings.html
│   └── assets/                     app-routes.js / hollow-routes.js / hollow-boot.js / pw-*.js / *.css / themes/ / fonts/ / graphics/
│                                   pages/nav.js（顶栏生成器）、pages/shell.js、pages/settings.js
├── example/                        example 程序
│   ├── app.json
│   └── web/                        index / gallery / motion / themes / blank / settings
│       └── assets/                 app-routes.js、hollow-samples.js、pages/<页名>.js
├── scripts/                        check.js（门1~3+1b）/ test.js（门5）/ pixcheck.js（门4）/ pack.ps1 / make-icon.js
├── docs/
├── .profile/ example/.profile/     Electron userData、窗口位置（按程序+外壳模式分目录，已 gitignore）
└── logs/ example/logs/             进程输出落盘（已 gitignore）
```

## 1. 分层与两个程序

页面只依赖 `window.HollowHost`（可选）与 `window.PW`，不出现 `require` / `process` / `ipcRenderer`。
没有宿主时页面照样能跑，只是没有原生对话框与注入层。注入层只**加**（`insertCSS` / `executeJavaScript`），
从不**改** `web/` 的字节。

**选程序**（`host/main.js` 顶部）：`--app=<id>` > 环境变量 `HOLLOW_APP` > 默认 `shell`。
`id` 只允许小写字母/数字/`-`/`_`；`shell` 映射仓库根，其余映射 `<根>/<id>`。
程序目录必须有 `app.json` 与 `web/index.html`，否则启动报错退出（不静默回落）。
程序各自拥有：

- `web/` 页面根；**共享资产回退**：静态服务器先在程序 `web/` 找，找不到再去仓库根 `web/`
  找（`/assets/apple-tokens.css`、`/assets/pages/nav.js` 这类平台文件都在根 `web/assets/`）。
  站根 `/` 只映射程序自己的 home 页，不会串到另一程序。
- `.profile/`：Electron userData（按 `frameless` / `overlay` 分目录）、`bounds.json`、`ui.json`。
- `logs/`：`<app>-YYYYMMDD.log`。

**路由单一来源**：每个程序的 `web/assets/app-routes.js` 只写声明，`web/assets/hollow-routes.js` 是唯一实现
（浏览器与 Node 共用，见 `host/main.js` 的 require）。`host` 的开屏页与站根、`pages/nav.js` 的药丸与齿轮、
`pw-state.js` 的程序记忆、`pixcheck.js` 的默认采样页与方案清单都从这里读；`test.js` 断言磁盘页面集合
等于路由表、HTML 里没有手抄 `data-nav`。

## 2. 启动时序

```
app.whenReady
 ├─ Menu.setApplicationMenu(null)
 ├─ lockPermissions(session.defaultSession)         权限请求/检查一律拒绝
 ├─ webRequest 字体长缓存兜底
 ├─ createWindow()
 │    ├─ new BrowserWindow(...)                      show:false; contextIsolation:true / nodeIntegration:false
 │    │    additionalArguments: --hollow-art=? --hollow-vt=? --hollow-ui=<ui.json> --hollow-schemes=...
 │    ├─ preload 在文档创建时：
 │    │    · 读 ui.json → ART_ON / UI_SCHEME
 │    │    · 注入静态皮肤（art 开=`#hollow-art-css` 含 30-motion+art.js / 关=`#hollow-skin-css` 只 10/20/27）
 │    │    · ART 开且 VT 开时不插 #hollow-vt-off，否则插它否掉跨文档转场
 │    ├─ dom-ready → insertCSS(chrome.css)
 │    │              皮肤/极光兜底（preload 已挂 #hollow-art-css 或 #hollow-skin-css 则跳过）
 │    ├─ did-finish-load → executeJavaScript(inject.js)（art 开时补跑 art.js）+ 记 [boot] 耗时
 │    ├─ did-navigate → 清 insertCSS key 记账
 │    └─ loadURL(splash data:URL)
 └─ listen(静态服务器) → 成功后 260ms 才 loadURL(homeUrl)
```

三条时序别当巧合：

1. **宿主能力在页面脚本之前交付**：`hollow-boot.js` 一建好 `window.PW` 就调用 `handHostCaps()`，
   `preload` 的 `HollowHost` 此时已就位——页面脚本在 `DOMContentLoaded` 就能拿到 `PW.ui.setArt` 等通道。
   `chrome/inject.js` 在 `did-finish-load` 再调一次 `PW.handHostCaps()`（幂等）并补 `hostInfo` / `pickDir` 等注入侧项。
2. **静态皮肤与动效拆两层**：`10-tokens / 20-surface / 27-contrast` 是设计系统之底（含对比度地板），
   始终注入；「背景动效」只决定 `30-motion.css + art.js`。preload 是首屏主通道（跨文档转场快照拍在
   load 那一刻，等 `dom-ready` 会晚一帧）；`dom-ready` 与 `did-finish-load` 都是兜底。
   `art.js` 带 `__artBooted` 防重入与 `__ART_OFF` 完整拆台（rAF、监听、`#art-bg`、样式）。
   清单在 `main.js` 的 `SKIN_CSS` / `artCssFiles()` 与 `preload.js` 的 `files` 两处，**必须同改**。
3. **splash 只停 260ms**：它证明程序在运行，不承载任何流程逻辑。

## 3. 两档外壳

| | `frameless`（默认） | `overlay` |
| --- | --- | --- |
| Electron 侧 | `frame: false` | `titleBarStyle: 'hidden'` + `titleBarOverlay` |
| 三颗钮 | 注入层画 `.hollow-lamps`（挂在 `header.pbar` 右端） | 系统画（Win11 Snap 布局等） |
| 钮的颜色 | 跟着配色方案 | 注入层量 `--pw-*` 算颜色后 `setOverlay` IPC 喂给系统 |
| 右端留白 | 10px | 现量 `env(titlebar-area-width)`，退 148px |
| 拖窗 | `header.pbar` 是拖区，交互件全部 `no-drag` | 同左 |

不新造标题栏，直接把页面自己的 `header.pbar` 当标题栏。`chrome.css` 里 `header.pbar` 设 drag，
里面每个可交互件（`button/a/input/select/textarea/.pseg/.more/.mpop/.hollow-lamps` 等）显式 `no-drag`；
新增挂在顶栏里的浮层要补进这份清单。frameless 下双击顶栏 = 最大化/还原由 `inject.js` 补齐，同样排除交互件。

overlay 改色走 `hollow-theme-change` + 盯 `<html>` class/`data-apple-mode` 的 MutationObserver +
1200ms 兜底，统一 60ms 防抖；颜色用 1px 探针解析 `--pw-canvas/--pw-panel/--pw-ink` 后混成实色，
对比度不足 3.2:1 改用黑白；三元组没变不发 IPC。

## 4. IPC、安全边界与偏好

页面唯一能碰宿主的门是 `HollowHost.invoke(op, arg)`，通道 `host:win`，op 走**双侧白名单**：
`preload.js` 的 `ALLOWED` 与 `main.js` 的 `ops` 键由 `scripts/test.js` 断言逐项一致。

| op | 参数 | 返回 | 备注 |
| --- | --- | --- | --- |
| `minimize/maximize/unmaximize/toggleMaximize/close` | — | — | 窗控 |
| `isMaximized` | — | bool | |
| `bounds` / `workArea` | — | rect | |
| `setOverlay` | `{color,symbolColor,height}` | bool | 仅 overlay 档有效 |
| `setArt` | `{on}` | `{ok,art,error}` | 先写 `.profile/ui.json` 再现场挂/拆动效层 |
| `setScheme` | `{scheme}` | `{ok,scheme,error}` | 非法值回 `native`，写 `ui.json` |
| `pickDir` | `{title,defaultPath}` | 路径字符串 / null | |
| `revealPath` | 路径 | `{ok,mode}` / `{error}` | 限制在程序目录内 |
| `info` | — | 对象 | `{app,title,mode,barH,port,url,art,vt,scheme,base,webRoot,electron,chrome,gpu}` |

安全边界（调研依据见 [06 §2.1](06-open-source-shell-research.md)）：

- `contextIsolation: true`、`nodeIntegration: false`、`webviewTag: false`。
- `sandbox: false` 是有意的取舍：preload 要读 `chrome/art/*` 做首屏注入；页面侧仍只拿白名单 IPC。
- 主进程 IPC 校验 `e.sender === win.webContents`，窗口销毁后一律拒绝；`ops` 用 `hasOwnProperty` 查表。
- `will-navigate` / `will-redirect` 只允许同源；`setWindowOpenHandler` 一律 `deny`（同源链接转当前窗加载）；
  外链只放行 `http:` / `https:` 校验后交 `shell.openExternal`；`will-attach-webview` 直接拦。
- `session.setPermissionRequestHandler` 与 `setPermissionCheckHandler` 默认全拒。
- preload 出口剥掉 Electron 的 `Error invoking remote method ...` 外壳，只留主进程写的那句错。
- 每页 `<head>` 的 CSP 保持 `script-src 'self'`；`check.js` 门1 直接禁止内联 `<script>`。

`HollowHost` 上除 `invoke` 与两个订阅口（`onMaxChanged(fn)`、`onPush(ch, fn)`）外只有
`isHost / art / vt / scheme` 四个只读值。页面不直接用 `HollowHost`：`hollow-boot.js` 把能力包成
`PW.isHost / PW.ui.setArt / PW.onPush`，`inject.js` 再补 `hostInfo` / `pickDir` / `revealExport`；
浏览器里没有这些通道，页面照常工作。

**界面偏好落盘**：`art`（布尔）与 `scheme` 写在各程序目录的 `.profile/ui.json`。主进程读取顺序是
`ui.json` > 命令行 `--art=` > `HOLLOW_ART` > `config.json` > 默认；配色以 `ui.json` 为准，没写过才回落
`native`。preload 经 `--hollow-ui=<路径>` 在文档创建时直接读它——配色不再依赖按 origin 分桶的
`localStorage`（静态服务器端口顺延后换 origin 会丢配色）。`hollow-boot.js` 的 `bootScheme()` 首屏以宿主值
覆盖 localStorage，老会话里的本地值做一次性回灌迁移。

## 5. 内置静态服务器

`http.createServer` 是模板的全部后端：无 Python、无子进程、无数据库，只读、只接 `GET`/`HEAD`。

| 口径 | 实现 |
| --- | --- |
| 解析顺序 | 先在程序 `WEB_ROOT` 找；不是 `/` 时再在共享根 `web/` 找（`..` 越界用 `resolve` 后的前缀比较挡掉） |
| 无后缀路由 | `/gallery` 依次试 `gallery`、`gallery.html`、`gallery/index.html`；`/` 映射到路由表 home 的 html |
| 缓存 | HTML/CSS/JS `no-store`；字体/图片 7 天 `immutable` |
| 端口顺延 | 默认 7911，被占则 +1 最多 9 次；顺延后 `CFG.url` 改写，页面链接随之正确 |
| 健康检查 | `GET /api/ping` → `{ok,app,name,title,mode,art,vt,scheme}` |
| CSP | 每页 `<head>` 紧跟 charset 的 meta；splash 页自带最紧策略 |

`script-src 'self'` 成立的前提是页面没有内联脚本：页内逻辑全在 `assets/pages/<页名>.js`；
`style-src 'unsafe-inline'` 是故意的（页面级 `<style>` 与 JS 写的 `style.*`）；注入层走宿主通道不受 CSP 约束。

## 6. 配置、日志与持久化

配置优先级：命令行 > 环境变量 > `host/config.json` > 默认。`--art=0 / HOLLOW_ART=0 / config.json "art": false`
都能关动效（`false`/`0` 不再被 `||` 链吃掉）；`ui.json` 一旦写过 art/scheme 就优先于这些启动档。

| 项 | 命令行 | 环境变量 | config.json 键 | 默认 |
| --- | --- | --- | --- | --- |
| 程序 | `--app=` | `HOLLOW_APP` | — | `shell` |
| 端口 | `--port=` | `HOLLOW_PORT` | `port` | `7911` |
| 外壳模式 | `--mode=` | `HOLLOW_MODE` | `mode` | `frameless` |
| 调试端口 | `--debugPort=` | `HOLLOW_DEBUG_PORT` | `debugPort` | 不开 |
| 背景动效 | `--art=0/1` | `HOLLOW_ART` | `art` | 开（以 ui.json 为准） |
| 跨页转场 | `--vt=0/1` | `HOLLOW_VT` | `vt` | 开 |

**窗口几何**：`.profile/<mode>/bounds.json`，启动先经 `clampBounds` 与所有显示器工作区求重叠
（≥120×60 可见）再采用，最大化时记 `getNormalBounds()`。

**日志**：`<程序目录>/logs/<app>-YYYYMMDD.log`（按 UTC 日期命名，行首本地时间）。在
`process.stdout/stderr.write` 一层做 tee，写不进去就置坏标记退回终端；`[boot] ready-to-show N ms` /
`[boot] did-finish-load N ms` 是启动打点。`uncaughtException` / `unhandledRejection` 记完现场按默认退出。

**程序记忆**（`pw-state.js`）：按页存界面形状到 `hollow.ui.<路由 id>`，`hollow.ui.last` 记最后动过的页；
只在新会话用行内提示条 `PW.banner` 公告。不存搜索词/表单/模态浮层。页名认页与跳转表从
`HollowRoutes.memTables()` 取，不再有手写登记表。

## 7. 自检门

| 门 | 文件 | 查什么 |
| --- | --- | --- |
| 门1 | `scripts/check.js` | 两程序页面结构配平、禁止内联脚本、全部 JS 可解析 |
| 门1b | `scripts/check.js` | 脚本作用域：回调引用了只声明在更深层的函数（含自检样本） |
| 门2 | `scripts/check.js` | 无回退 `var(--x)` 必须有定义（含 CSS / `setProperty`） |
| 门3 | `scripts/check.js` | `chrome/` 注入层选择器的 class/id/data-* 必须在页面或注入脚本存在 |
| 门4 | `scripts/pixcheck.js` | 截真实像素算对比度；`--app=shell\|example` 从各自路由表取 gate 页面与方案 |
| 门5 | `scripts/test.js` | 路由单源、shell 不依赖 example、app.json、IPC 白名单同步、安全边界、pack/pixcheck 卫生、作用域 |

细节与常见坑见 [05-extend.md](05-extend.md) §6~§8。
