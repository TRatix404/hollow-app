# 07 · 升级方案：两个程序（shell + example）+ 从 hub / 开源外壳收回来的硬功夫

依据：[docs/06-open-source-shell-research.md](06-open-source-shell-research.md) 的样本核对，
以及 MyMap/hub 已经在真机跑过的通用设施。范围只限「空壳桌面模板」本身该有的东西：
不搬 hub 的业务（录像库、下载、场景、插件、提权等一个都不进来）。

## 1. 目标：一个仓库，两个可直接启动的程序

| 程序 | 定位 | 页面 | 启动方式 |
| --- | --- | --- | --- |
| **shell**（空程序 / 外壳） | 拿去当新项目基底的最小程序：一套设计系统 + 注入层 + 宿主 + 一页空白起手 | 只有 `/` 一页：标题、一条说明、一个外观按钮、一个 toast 演示 | `npm start` / `npm run start:shell` |
| **example**（样例程序） | 展示这套设计系统与运行时能力的陈列台，可整目录删掉不影响 shell | 总览 / 控件 / 动效 / 配色 / 空白 / 设置（6 页） | `npm run start:example` |

两档外壳模式（frameless / overlay）、纯净档（`--art=0 --vt=0`）两边都能用；
两个程序各有自己的 `.profile/`（窗口位置、`ui.json`）与 `logs/`，互不覆盖，可以同时开。

### 1.1 目录布局

```
hollow-app/
├── app.json                      shell 程序元数据（id/name/title）
├── host/main.js                  共享宿主：按 --app / HOLLOW_APP 选程序根
├── host/preload.js               共享 preload
├── chrome/                       共享注入层（窗控、极光层）
├── web/                          shell 程序的 web 根（同时是共享平台资产的兜底根）
│   ├── index.html                外壳最小首页
│   └── assets/
│       ├── app-routes.js         shell 路由声明（只一行 home）
│       ├── hollow-routes.js      路由表逻辑（唯一实现，浏览器 + Node 共用）
│       ├── hollow-boot.js        平台引导层（含 bootPage / mountSchemeGrid / handHostCaps）
│       ├── pw-*.js / *.css / themes/ / fonts/ / graphics/   共享设计系统
│       └── pages/{nav.js,shell.js}
├── example/                      example 程序
│   ├── app.json
│   └── web/
│       ├── index.html / gallery.html / motion.html / themes.html / settings.html / blank.html
│       └── assets/
│           ├── app-routes.js     example 路由声明（6 页）
│           ├── hollow-samples.js 样例专用小手（可删）
│           └── pages/{index,gallery,motion,themes,settings,blank}.js
├── scripts/{check.js,pixcheck.js,test.js,pack.ps1}
├── docs/
└── .profile/ example/.profile/ logs/ example/logs/   运行期，gitignore
```

**共享资产怎么来**：宿主静态服务器按顺序在 `[程序 web 根, 根 web/]` 找文件。
`/assets/apple-tokens.css`、`/assets/pages/nav.js` 这类平台文件落在根 `web/assets/`，
example 只放自己的页面、页面脚本、`app-routes.js`、`hollow-samples.js`。
`/` 与 `/index.html` 只从程序自己的 web 根取，不会串页。
Shell 页面只依赖共享资产，把 `example/` 整目录删掉后 shell 照常跑（门 5 会验）。

### 1.2 程序解析（host/main.js）

- `--app=<id>` > 环境变量 `HOLLOW_APP` > 默认 `shell`；`<id>` 只允许目录名安全字符。
- 程序目录：`shell` = 仓库根；其余 = `<根>/<id>`（当前仓库内置 `example`）。
  目录里必须有 `app.json` 与 `web/index.html`，否则启动报错并退出（不静默回落）。
- `app.json` 字段：`id`、`name`（Electron app name）、`title`（窗口标题）、`appId`（Windows AppUserModelId）。
- 每个程序各自：`web/` = 页面根；`.profile/` = 运行期数据；`logs/` = 日志；
  `assets/icon.png` 仍用共享图标（可按程序放自己的图标后续再说，本次不做）。
- 静态服务器 `/api/ping` 增回 `app`、`title`；`LANDING`/`HOME_HTML`/配色白名单来自该程序路由表与共享常量。

### 1.3 路由单一来源（两个程序各一份声明）

新增 `web/assets/hollow-routes.js`（唯一实现）与各程序的 `assets/app-routes.js`（纯声明，UMD）。

每条路由字段：`id`、`url`、`html`、`nav`（顶栏药丸文案，空 = 不进导航）、
`tool`（工具页，顶栏右侧图标钮，如设置）、`name`（程序记忆里的人话）、
`gate`（进不进 `pixcheck` 像素门）、`bare`（页面故意不挂 `nav.js`）、`home`（开屏页/站根，最多一行）。

| 谁读路由表 | 怎么读 |
| --- | --- |
| `host/main.js` | `HOME_HTML`、`LANDING`、`/api/ping` 的标题 |
| `web/assets/pages/nav.js`（共享） | 生成 `.branchnav .bn[data-nav]` 与右上角 `.toolnav`（settings 齿轮），生成后补一次 `PW.layoutPills(false)` |
| `web/assets/pw-state.js` | `pageNow()` 认页、`URL_OF/NAME_OF`、`forget()` 清哪些键 |
| `scripts/pixcheck.js` | 默认 `--pages` 取 `gatePages()`，`--schemes` 取方案清单 |
| `scripts/test.js` | 断言磁盘页面集合 == 路由表，HTML 不再手抄 `data-nav`，每页加载路由脚本，example 带导航的页都挂 `nav.js` |

页面改动：example 六页的 `<nav>` 改成空壳
`<nav class="branchnav pseg" aria-label="页面"><span class="pill" aria-hidden="true"></span></nav>`，
`</body>` 前加 `<script src="/assets/pages/nav.js"></script>`；设置不再占药丸，改右上角齿轮。
shell 首页没有导航条，只留品牌、外观按钮与一个说明卡。

## 2. 宿主与 preload：从调研抄回来的硬化与体验

1. **导航 / 新窗口 / 权限**
   - `will-navigate`：只允许与 `CFG.url` 同源；其余 `preventDefault`，`http(s)` 外链交给
     `shell.openExternal`（先 `new URL` 且协议只认 `http:` / `https:`），其它协议丢掉。
   - `setWindowOpenHandler`：一律 `{ action: 'deny' }`；外链走上面同一条校验后打开系统浏览器。
   - `will-attach-webview`：`preventDefault`。
   - `session.setPermissionRequestHandler` / `setPermissionCheckHandler`：一律拒绝并记一行日志。
   - IPC：`ipcMain.handle('host:win', ...)` 先验证 `e.sender === win.webContents`（窗口销毁后一律拒），
     再查 `ops[op]`；`preload` 出口剥离 Electron 的 `Error invoking remote method` 外壳。
   - 窗口偏好保持 `contextIsolation: true` / `nodeIntegration: false`；`sandbox: false` 的取舍写在
     docs/01，不偷偷改也不假装合规。
2. **界面偏好落盘 `.profile/ui.json`**
   - `art`、`scheme` 两位；`CFG.art` 读取顺序：`ui.json`（写过就以它为准）> `--art=` / `HOLLOW_ART` >
     默认 **开**（模板保留极光默认展示；example 设置页可关）。
   - preload 通过 additionalArguments 拿 `--hollow-ui=<路径>`，在文档创建时直接读出
     `art` 与 `scheme`；`HollowHost.art` / `HollowHost.scheme` 供首屏使用。
   - `PW.setScheme` 写 localStorage 同时 `invoke('setScheme')` 落盘；`hollow-boot` 的
     `bootScheme()` 首屏以宿主值为准覆盖 localStorage，老会话 localStorage 值做一次迁移。
   - `setArt` IPC：先写 `ui.json` 再现场切（见下）。
3. **静态皮肤与极光动效拆开**
   - `SKIN_CSS = 10-tokens / 20-surface / 27-contrast` 常驻（含对比度地板）；
     `30-motion.css + art.js` 才是「背景动效」。
   - preload 首屏：皮肤始终注入（art 开时连 30 一起、style id `hollow-art-css`；
     art 关时只皮肤、id `hollow-skin-css`）；art.js 加 `AbortController` + `onL()` +
     `__ART_OFF` 完整拆台（摘监听、停 rAF、撤 `#art-bg` 与样式、清闸门）。
   - 主进程 `dom-ready` 兜底注入、`did-navigate` 清 insertCSS key、`applyArtLive(on)` 现场切换
     （关：`__ART_OFF()` + 撤动效样式 + 挂静态皮肤；开：撤静态皮肤 + 灌 10/20/27/30 + 重跑 art.js）。
   - `20-surface.css` 补 `html body.hollow{background:transparent}`，保证无 art 时页面底色仍有页面自己画。
   - `HollowHost.art` 现场切后由页面回话/再读 `PW.ui.setArt()` 的返回值更新，不等重启。
4. **日志与启动打点**
   - `host/main.js` 最早处 `BOOT_T0`，stdout/stderr tee 到 `<程序目录>/logs/<id>-YYYYMMDD.log`
     （写不进就置坏标记退回终端，不抛错）。
   - `console.log('[boot] ready-to-show Nms')` / `did-finish-load`；`uncaughtException`/
     `unhandledRejection` 记完现场再按默认退出（不吞异常）。
5. **能力交付时序**
   - `hollow-boot.js` 顶部建 `PW` 后立刻调用 `handHostCaps()`：有 `HollowHost.invoke` 就把
     `PW.isHost`、`PW.ui`（`setArt`）、`PW.onPush` 等通道建好，页面脚本在 DOMContentLoaded
     就能看到宿主；`chrome/inject.js` 的 `handCapabilities()` 改为调 `PW.handHostCaps()`
     再补 `hostInfo`、`pickDir`、`revealExport` 等注入侧项，重复调用幂等。
   - `PW.handHostCaps()` 同时保留为公开方法供 inject 再调。

## 3. 平台层补件与设计系统修复

- **搬到平台层**（从 `hollow-samples.js` 挪出，example 仍可用）：
  - `PW.schemeCards` / `PW.mountSchemeGrid(grid, opt)`（11 套官方 hex 色卡、点击切配色、`hollow-theme-change` 同步选中）
  - `PW.bootPage(opt)`：药丸定位 + `PW.mem.init/collect/apply/greet` + 标 ready
  - 样例层 `hollow-samples.js` 只留下 `Hollow.contrast/resolved` 等样例小手，`HB.mountSchemeGrid` /
    `HB.bootPage` 调用处改走 `PW.*`（或薄包装转调，避免样例页脚本改动过大——优先直接改调用点）。
- **对比度与组件修复**（来自 hub，对 example + shell 都生效）：
  - `27-contrast.css` 新增 §13 `--pw-btn-ink`，覆盖 everforest/ayu/catppuccin/solarized 明暗档；
    `pw-components.css` 的 `.pbtn` 字色改 `var(--pw-btn-ink, var(--pw-ink))`。
  - `.pchip` 状态色接 `--pb-hue/--pb-tx` 角色；新增 `.pmeter` / `.pmeter-meta` / `.toolnav`；
    `.pselect` 进 `pick/read` 采样窗（`pixcheck.js`）。
  - `hollow-pages.css`：
    - `[hidden]{display:none!important}` 与 `.card[hidden]` 防布局属性压过 hidden；
    - `.result` 去掉空态多余的 `margin-top`（`:empty` 归零）；
    - `.empty` 空态样式；`.well.plain{border:0}`；
    - 顶栏内 `.pchip` 收紧尺寸；
    - `.skeleton`（四态 UI 的加载骨架）与 reduced-motion 关闭动画；
    - 保留 `.schemeopt` 的 3D 倾斜（`art.js` 的 `TILT_SEL` **保留** `.schemeopt, [data-tilt]`，
      因为 example 动效页还在用 `data-tilt`，不能像 hub 那样删掉）。
  - `pw-select.js`：`pselect` 同步 `title`；`pw-dialog.js`：补 `PW.fmtBytes` / `PW.fmtDur`（样例/新页可直接用）。
  - 设置页：外观三档、配色色卡走 `PW.mountSchemeGrid`、背景动效改成真正可拨的开关
    （`PW.ui.setArt`，显示写盘失败）、transitions 只读读数、宿主读数、程序记忆（键名校验修掉
    `ps.*` 历史残留 → `hollow.*`）。

## 4. 门与脚本

| 门 | 文件 | 变化 |
| --- | --- | --- |
| 门1~3 | `scripts/check.js` | 扫描 `web/` + `example/web/`；新增「门1b 脚本作用域」（hub 的 `jsMaskCode` + `scopeViolations`：禁 `process`/`require`/`ipcRenderer` 等泄漏进页面脚本）+ 自检样本；CSS 死选择器活着集合计入 example 与共享 `pages/nav.js` |
| 门4 | `scripts/pixcheck.js` | `--app=shell|example`（默认 example）；页面与方案从路由表/共享常量取；采样器加 `.pselect`；导航 URL 支持 `/` 与无后缀路径 |
| 门5（新） | `scripts/test.js` | 结构/卫生自检：页面集合 == 路由表、HTML 无手抄 `data-nav`、路由脚本加载齐全、`nav.js` 规则、无内联 `<script>`、`preload` 白名单与主进程 `ops` 键一致、shell 不依赖 example 专属文件、`pack.ps1` UTF-8 BOM 检查 |
| 打包 | `scripts/pack.ps1` | 加 `-App shell|example|all`（默认 shell）：只打该程序与共享平台（example 包带 `--app=example` 启动器；shell 包**不含** `example/`）；zip 名 `hollow-shell-…` / `hollow-example-…`；启动器内容保持 ASCII |

`package.json` 脚本：

```json
"start": "electron host/main.js --app=shell",
"start:shell": "electron host/main.js --app=shell",
"start:example": "electron host/main.js --app=example",
"start:overlay": "electron host/main.js --app=shell --mode=overlay",
"start:plain": "electron host/main.js --app=shell --art=0 --vt=0",
"start:example:overlay": "electron host/main.js --app=example --mode=overlay",
"start:example:plain": "electron host/main.js --app=example --art=0 --vt=0",
"serve": "node host/main.js --app=shell",
"serve:example": "node host/main.js --app=example",
"start:debug": "electron host/main.js --app=example --debugPort=9333",
"start:debug:shell": "electron host/main.js --app=shell --debugPort=9333",
"check": "node scripts/check.js",
"test": "node scripts/test.js",
"pixcheck": "node scripts/pixcheck.js",
"icon": "node scripts/make-icon.js",
"pack": "powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -App shell",
"pack:example": "powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -App example -WithElectron",
"pack:src": "powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -App shell"
```

（`pack` 默认仍带 Electron；上面是示意，落地时以 `pack.ps1` 参数为准：`pack`/`pack:src` 对 shell，
`pack:example`/`pack:example:src` 对 example。）

## 5. 文档同步

- `README.md`：两个程序怎么起、目录图、门清单、文档索引加 06/07。
- `docs/01-architecture.md`：两层程序结构、`--app`、静态资产回退、`ui.json`、preload 首屏、
  导航/权限硬化、`sandbox:false` 取舍说明。
- `docs/02-design-system.md`：`PW.mountSchemeGrid/bootPage`、新增组件（`.pmeter`/`.toolnav`/`.empty`/`.skeleton`）、
  `--pw-btn-ink`。
- `docs/03-color-schemes.md`：设置页现场切配色 + `ui.json`、静态皮肤不随动效关闭。
- `docs/04-motion.md`：Art 运行时可拆台、静态皮肤与 30-motion 拆分、`__ART_OFF`。
- `docs/05-extend.md`：加页流程改为「路由表一行 + 页面 + 页面脚本」，两个程序怎么选、怎么打包。

## 6. 实施顺序（每一批一个独立提交）

1. `docs: add the open-source shell survey and the two-program upgrade plan`（本文件 + 06）。
2. `web: make the route table the single source of page registration`：`hollow-routes.js`、两份 `app-routes.js`、
   `nav.js`、`pw-state.js` 改读路由、example 页面去掉手抄导航并挂 `nav.js`、6 页迁入 `example/web/`、
   shell 新首页与 `scripts/test.js` 路由断言（先只做路由相关断言）。
3. `host: run shell and example as two apps from one host`：`--app` 解析、`app.json`、静态资产回退、
   按程序分 `.profile/logs`、`package.json` 脚本；同步 `check.js` 扫描与 `pixcheck.js` 读路由表。
4. `host: harden navigation, IPC and permissions`：安全项 + preload 错误壳/`onPush` + 测试门补充。
5. `boot: deliver host capabilities before page scripts run`：`handHostCaps` 搬进 `hollow-boot`、inject 幂等。
6. `settings: persist ui preferences and split static skin from aurora`：`ui.json`、`setScheme`/`setArt`、
   preload 首屏注入、`applyArtLive`、art.js 拆台、30-motion 拆分、`20-surface` 底色修正、settings 页改造。
7. `design: adopt the contrast and component fixes from hub`：`--pw-btn-ink`、`.pmeter`/`.toolnav`/`.empty`/`.skeleton`、
   `mountSchemeGrid`/`bootPage` 搬平台层、`fmtBytes`/`fmtDur`、`pselect` 同步与 pixcheck 采样。
8. `tooling: gate scripts, scope checks and two-app packaging`：`check.js` 门1b + 扫描扩展、`test.js` 全量、
   `pixcheck.js` 完善、`pack.ps1` `-App`。
9. `docs: document the two programs and the upgraded host`：README 与 01~05 同步；最后清理本次调研临时目录。

## 7. 验收口径

- `npm run check`：门1 / 门1b / 门2 / 门3 全绿（含 example 页面与作用域自检样本）。
- `npm run test`：门5 全绿。
- 浏览器裸开（`node host/main.js --app=shell` 与 `--app=example`）：
  - shell `/` 正常、`/api/ping` 返回 `app:'shell'`；example `/` 为总览、六页导航由路由生成、设置齿轮存在。
  - 两个程序端口冲突时第二个能顺延；两者 `.profile` 不互相覆盖。
- Electron 实跑（按情况手工/自动化）：frameless 与 overlay 两档起窗、三颗灯/系统钮正常；
  art 开/关现场切换不改页面结构、配色切换立即生效且重启后仍保留；
  外链点击走系统浏览器，非法协议被拒；页面尝试 `will-navigate` 外域被拦。
- `npm run start:debug` + `npm run pixcheck`：example（至少 gallery/motion/themes/settings）与
  `--app=shell` 都不低于像素地板。
- 打包：`-App shell` 与 `-App example` 各出一个 zip，解压后按启动器能起（空壳包不含 `example/`）。

## 8. 明确不做

- 不搬 hub 的业务模块（proc/library/scene/download/plugins/compat/elev 等）与它依赖的 `lib/`。
- 不引入新的 npm 运行时依赖；Electron Fuses（`@electron/fuses`）本轮只记录在 06，不做翻位。
- 不引入 Playwright/TypeScript/构建工具；仍是原生 JS + Node 脚本。
- 不做自动更新/托盘/安装器；模板保持“解压即用”。
