# 06 · 成熟开源外壳调研：哪些做法值得抄，哪些只是反面教材

这份文档回答一个具体问题：**hollow-app 这次升级里，哪些外壳层做法来自真正在跑的开源项目，
哪些只是看起来像那么回事。** 所有样本都实际克隆到本机（`.tmp/research/repos/`，gitignore 的临时目录）
并读到了源码，不是只看 README 或首页截图。

复现方式：`git clone --depth 1 <repo>` 后记下 `git rev-parse --short HEAD`，逐文件核对。
样本覆盖四类：Electron 官方最小示例 / 脚手架 / 真实桌面应用，以及 Tauri、Wails、Neutralino 三个非 Electron 外壳。

## 1. 样本清单

| 项目 | 形态 | 本机核对 commit | 核对时最新 push | 看的是哪些文件 |
| --- | --- | --- | --- | --- |
| [electron/minimal-repro](https://github.com/electron/minimal-repro) | Electron 官方最小复现仓 | `0ad340c` | 2026-12-17 | `main.js`、`preload.js`、`index.html`（CSP meta） |
| [electron/forge](https://github.com/electron/forge) | Electron 官方脚手架 | `bfde1b3` | 2026-12-17 | `packages/template/base|vite|webpack`、`forge.config`（Fuses） |
| [electron-react-boilerplate](https://github.com/electron-react-boilerplate/electron-react-boilerplate) | 高星社区脚手架（24k★） | `e5b8242` | 2026-12-17 | `src/main/main.ts`、`src/main/preload.ts`、`.erb/scripts/smoke-test.cjs`、CI |
| [cawa-93/vite-electron-builder](https://github.com/cawa-93/vite-electron-builder) | 社区脚手架 | `43805f5` | 2026-08-03 | `src/main/modules/*`、`src/preload/index.ts`、`tests/e2e` |
| [electron-vite/electron-vite-vue](https://github.com/electron-vite/electron-vite-vue) | 社区脚手架 | `8c395cd` | — | `src/main/index.ts`、`src/preload/index.ts` |
| [GitHub Desktop](https://github.com/desktop/desktop) | 真实 Electron 应用（22k★） | `562197e` | 2026-12-18 | `app/src/main-process/*`（IPC、日志、崩溃、窗口、导航） |
| [tauri-apps/create-tauri-app](https://github.com/tauri-apps/create-tauri-app) | Tauri 官方脚手架 | `5f10a6e` | 2026-12-19 | `templates/_base_/src-tauri/*`、`capabilities/default.json`、`Cargo.toml` |
| [neutralinojs/neutralinojs-minimal](https://github.com/neutralinojs/neutralinojs-minimal) | Neutralino 官方最小模板 | `7e0ba28` | 2026-05-07 | `neutralino.config.json` |
| [wailsapp/wails](https://github.com/wailsapp/wails) | Wails 官方仓（37k★） | `9992d6a` | 2026-12-19 | `v2/pkg/templates/templates/*`、`v3/pkg/templates/*`、`v3/pkg/application` |
| [Electron 安全文档](https://www.electronjs.org/docs/latest/tutorial/security) | 官方规范 | 在线文档 | 2026-12 | 20 条安全检查表 |

## 2. 值得抄进 hollow-app 的做法

### 2.1 窗口与 IPC 边界

- **窄 preload、白名单通道**是共识，但细节见真章：
  - electron-react-boilerplate 的 preload 用 typed `Channels` 包一层 `sendMessage / on / once`，
    把 `IpcRendererEvent` 从回调里剥掉，页面拿不到 sender 对象。
  - GitHub Desktop 的 `ipc-main.ts` 给每个 `ipcMain.on/once/handle` 监听套了 `safeListener`，
    用 `isTrustedIPCSender(event.sender)` 校验来源；`trusted-ipc-sender.ts` 维护注册表，
    窗口销毁即移除。
  - 结论：hollow 的 `ALLOWED` 白名单本来就是对的方向，这次补两处——**主进程侧校验 sender**，
    以及 **preload 出口剥掉 Electron 的 `Error invoking remote method ...` 包装**。
- **导航与新窗口默认收紧**：
  - GitHub Desktop：`will-navigate` 一律 `preventDefault`；`setWindowOpenHandler` 一律 `deny`；
    外链先 `parseHTTPURL` 校验再 `shell.openExternal`。
  - vite-electron-builder：`ExternalUrls` 按 origin 白名单 + 拒绝新窗口；
    `BlockNotAllowedOrigins` 在 `will-navigate` 上拦非白名单 origin。
  - 结论：hollow 现有的 `setWindowOpenHandler` 允许同源新窗口、外链未校验协议，太松。
    改为：新窗口一律 `deny`，外链只放行 `http:` / `https:` 后交给系统浏览器；
    `will-navigate` 只允许同源（外加 `page` 内锚点/同页 hash），其余拦掉；
    `will-attach-webview` 直接拦。
- **权限请求默认拒绝**（Electron 安全文档）：模板页面不需要摄像头/麦克风/定位/通知，
  应显式 `session.setPermissionRequestHandler((wc, perm, cb) => cb(false))`，
  并在 `setPermissionCheckHandler` 给同样的否定。排障时把拒绝原因写进日志。
- **渲染隔离**：官方 20 条要求 `contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`。
  hollow 前两条已有；`sandbox` 因 preload 需要读 `chrome/art/*` 而暂时保持 `false`，
  这是已知取舍，写进文档并在打包阶段用 Fuses 补强，而不是假装没这回事。
- **打包加固**：electron-forge 的 `forge.config` 挂了 `FusesPlugin`：
  `RunAsNode: false`、`EnableCookieEncryption: true`、`EnableNodeOptionsEnvironmentVariable: false`、
  `EnableNodeCliInspectArguments: false`、`EnableEmbeddedAsarIntegrityValidation: true`、
  `OnlyLoadAppFromAsar: true`，同时 `asar: true`。hollow 的 `pack.ps1` 目前是目录包，
  这次先在方案里记下，不在本轮塞进需要新依赖的 fuses 翻位。

### 2.2 生命周期、日志与崩溃现场

- **结构化/可落盘日志**：
  - GitHub Desktop 用 winston 同时写控制台和按天轮转的文件（保留 14 天，写日志永不抛错）。
  - hub 的做法（对本项目更直接）：在 `process.stdout/stderr` 的 `write` 这一层做一次 tee，
    写到 `<app>/.profile/../logs/<app>-YYYYMMDD.log`，写不进去就置坏标记安静退回终端。
    hollow 这次直接采用这个薄版，并给启动链打 `[boot] ready-to-show / did-finish-load` 时间点。
- **未捕获异常先留现场再退出**：GitHub Desktop 有 fatal-once 守卫避免崩溃循环；
  hub 的 `diag.attach(app)` 在 `uncaughtException` / `unhandledRejection` 里记完再按默认退出。
  比“吞掉异常继续跑”诚实，也比“什么都没留下”可查。
- **单实例与窗口状态**：两家都有 `requestSingleInstanceLock` / `second-instance` 聚焦，
  GitHub Desktop 用 `electron-window-state`，hollow 已有自己的 `bounds.json + clampBounds`，
  保留并补上“启动时日志”。

### 2.3 设置落盘与首屏一致

- GitHub Desktop 用 `electron-window-state` 持久化窗口；hub 更进一步：
  **界面偏好落 `.profile/ui.json`，preload 在文档创建时通过 `--hollow-ui=<path>` 读取并注入首屏**，
  配色不再依赖按 origin 分桶的 `localStorage`（端口顺延后配色“自己变回去”的根因）。
  hollow 的静态服务器本来就有端口顺延（`EADDRINUSE` 尝试 +1），所以这个缺陷同样存在，这次一起修。
- 现场切换不要求重启：hub 把“背景动效”做成 `setArt` IPC，写盘后立即在当前文档挂/拆极光层，
  并让下一个文档由 preload 读到同一份结论。
- 关键教训：**静态皮肤（10/20/27）不能跟着装饰开关一起关**。hub 实测动效关掉时有 15 格按钮字
  掉到 1.58~4.43；所以拆成「静态皮肤常驻 + 30-motion/art.js 随开关」，preload 与主进程共用同一份清单。

### 2.4 脚手架的分层与测试

- **模块化运行器**（vite-electron-builder）：`ModuleRunner` 管理 `AppModule.enable(context)`，
  窗口、单实例、外链、自动更新各自成模块。hollow 规模小，不照搬运行器，但采用同一个原则：
  `host/main.js` 只留窗口/服务器/IPC/静态服务，应用清单与路由是独立文件。
- **端到端冒烟**（electron-react-boilerplate 的 `.erb/scripts/smoke-test.cjs`）：拉起应用、
  连 CDP WebSocket、断言 DOM 与 IPC 往返、断言零异常后杀进程；vite-electron-builder 用 Playwright
  断言窗口可见、未崩溃、preload 暴露正确。hollow 已有 CDP 像素门 (`pixcheck.js`)，
  这次新增结构性自检 `scripts/test.js`（路由单一来源、页面脚本作用域、HTML 约束等），
  Electron 实跑仍走 `npm run start:debug` + `pixcheck`，不引入 Playwright 重依赖。
- **更新只在打包态启用**：electron-react-boilerplate 的 `startAutoUpdates` 用 `app.isPackaged` 守卫，
  失败只记日志不打断启动。hollow 没有自动更新，保持没有；这条只作为“以后接更新别裸奔”的备注。

### 2.5 其他外壳的启发

- **Tauri capabilities**：权限按窗口/能力文件最小授权（base 模板只给 `core:default` + `opener:default`）。
  对应到 hollow 就是 `preload` 的操作白名单：每项都是页面真的用的，不预留。
- **Neutralino `nativeAllowList` + `tokenSecurity`**：显式允许表 + 一次性 token 验证本地服务调用。
  hollow 的本地静态服务器只监听 `127.0.0.1`、不暴露写接口，这一点已达标；
  `tokenSecurity` 那种对本机端口再上 token 的思路暂不需要（无业务接口）。
- **Wails**：`SingleInstance` 选项、生命周期钩子（`startup/domReady/beforeClose/shutdown`）、
  嵌入前端资源。hollow 已有单实例与启动时序；生命周期钩子不需要引入，文档里保留对照。

## 3. 反面教材（看源码才发现的）

| 样本 | 问题 | 为什么不抄 |
| --- | --- | --- |
| electron-vite-vue (`8c395cd`) | `contextBridge.exposeInMainWorld('ipcRenderer', ipcRenderer)` 直接暴露原始 ipcRenderer；子窗口用 `nodeIntegration: true, contextIsolation: false` | 等于把整个主进程通道交给页面；hollow 坚持白名单 `invoke(op)` |
| GitHub Desktop (`562197e`) | 主窗口仍是 `nodeIntegration: true, contextIsolation: false` 的旧架构 | 历史包袱，不能当安全样板；只抄它的 IPC sender 校验与日志/崩溃处理 |
| Tauri base 模板 (`5f10a6e`) | `tauri.conf.json` 里 `security.csp: null`、`withGlobalTauri: true` | 模板为了好上手默认放开；生产应用应自己开 CSP，hollow 每页已有严格 CSP meta |
| Electron Forge 模板 | 主进程模板无条件 `openDevTools()` | 桌面模板不应默认弹调试器；hollow 只在 `--debugPort` 时开 CDP |
| Neutralino minimal | 前端用 inline `onclick` 调全局 `Neutralino.*` | 内联脚本与严格 CSP 冲突；hollow 全部页面脚本走 `/assets/pages/*.js` |

## 4. hollow-app 现状对账

| 维度 | 常见做法 | hollow 升级前 | 本次动作 |
| --- | --- | --- | --- |
| preload 通道 | 窄接口 + 白名单 + 剥离错误壳 | 白名单有；错误壳未剥；无通用推送口 | 剥壳、加 `onPush`、能力在 `hollow-boot` 首屏交付 |
| IPC sender | 主进程校验来源 | 无校验 | 只接受当前主窗口 `webContents` |
| 导航 / 新窗口 | 默认拒绝，外链校验协议 | 同源新窗口放行，外链未校验协议 | 新窗口全拒，`http(s)` 外链先 parse 再开；`will-navigate` 仅同源 |
| 权限 | 默认拒绝 | 未设置 | `setPermissionRequestHandler` / `setPermissionCheckHandler` 全拒 |
| CSP | 每页 meta | 已有且较严 | 保留；`check.js` 额外禁止内联 `<script>` |
| 设置落盘 | 宿主侧文件，首屏注入 | 只有 localStorage（按端口分桶） | `.profile/ui.json` + preload 首屏注入配色 |
| 极光开关 | 现场可开关，静态皮肤不丢 | 只会整层随启动关 | 拆静态皮肤 / 动效，`setArt` 现场开合 |
| 日志 | 落盘 + 启动打点 | 仅终端 console | stdout/stderr tee 到 `<app>/logs/*.log` + boot 打点 |
| 单实例 / 窗口恢复 | 单实例 + 状态恢复 | 已有 | 保留 |
| 页面清单 | 单一路由表 | 6 页手工抄导航 + `URL_OF` + `pixcheck` 写死 | 路由单一来源（`app-routes.js` + `hollow-routes.js`） |
| 打包 | fuses / asar / 文件白名单 | 自定义 zip 白名单 | 保留；Fuses 记入后续事项 |
| 冒烟 | CDP / Playwright | 只有 `check.js` + `pixcheck.js` | 新增 `scripts/test.js`；`pixcheck` 改成读路由表 |

## 5. 来源

- [Electron Security Checklist](https://www.electronjs.org/docs/latest/tutorial/security)
- [electron/minimal-repro](https://github.com/electron/minimal-repro)
- [electron/forge](https://github.com/electron/forge)
- [electron-react-boilerplate/electron-react-boilerplate](https://github.com/electron-react-boilerplate/electron-react-boilerplate)
- [cawa-93/vite-electron-builder](https://github.com/cawa-93/vite-electron-builder)
- [electron-vite/electron-vite-vue](https://github.com/electron-vite/electron-vite-vue)
- [desktop/desktop](https://github.com/desktop/desktop)
- [tauri-apps/create-tauri-app](https://github.com/tauri-apps/create-tauri-app)
- [neutralinojs/neutralinojs-minimal](https://github.com/neutralinojs/neutralinojs-minimal)
- [wailsapp/wails](https://github.com/wailsapp/wails)
- [Tauri v2 security / capabilities docs](https://v2.tauri.app/security/capabilities/)
