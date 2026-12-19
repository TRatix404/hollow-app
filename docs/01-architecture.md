# 01 · 架构

模板只有三个运行时目录，加起来不到 1500 行。每一层存在的理由都是**能被单独扔掉**：
去掉 `chrome/`，页面在浏览器里照常；去掉 `web/` 的样例页，外壳照常起窗。

```
hollow-app/
├── host/            Electron 主进程 + preload（3 个文件，无业务）
│   ├── main.js          窗口、生命周期、IPC、内置静态服务器
│   ├── preload.js       艺术层早班车、转场回退、window.HollowHost 通道
│   └── config.example.json  复制成 config.json 即可持久改配置
├── chrome/          运行时注入层（不改 web/ 的字节）
│   ├── chrome.css       窗控、拖区、顶栏留白
│   ├── inject.js        三颗灯 / overlay 配色 / 下拉逃逸 / 能力交付
│   └── art/             极光艺术层：10-tokens → 20-surface → 27-contrast → 30-motion + art.js
├── web/             页面与设计系统本体（纯静态，浏览器可直开）
│   ├── *.html           index / gallery / motion / themes / settings
│   └── assets/          apple-tokens → pw-base → pw-components → hollow-pages → themes/ → fonts/ → graphics/
├── scripts/pack.ps1 绿色版打包（生成 zip + 三个双击启动器）
├── scripts/check.js 门1~3：页面解析 / token 有无定义 / 注入层死选择器
├── scripts/pixcheck.js 门4：截屏解像素，按最差面簇卡对比度地板
├── docs/            本套文档
└── .profile/        Electron userData 与窗口位置（按外壳模式分目录，已 gitignore）
```

## 1. 为什么是三层

原项目里，页面脚本一开始就直接读 Electron 的东西（宿主对象、原生路径、窗控）。
结果是：**页面离开 Electron 就打不开**，想在浏览器里看一眼设计系统要装整套依赖。

本模板把这条依赖反过来接：

| 层 | 能看见谁 | 看不见谁 |
| --- | --- | --- |
| `host/` | 文件系统、Electron API | 页面内容（只发字节） |
| `chrome/` | 页面 DOM（运行时读/叠样式） | **不改 `web/` 里任何一字节** |
| `web/` | `window.HollowHost`（可选） | 没有 HollowHost 时全部功能照常，只是没有原生对话框 |

判据很硬：`web/` 里任何文件都不许出现 `require`、`process`、`ipcRenderer`。
注入层只**加**（`insertCSS` / `executeJavaScript`），从不**改**。
所以 `HOLLOW_ART=0 HOLLOW_VT=0` 起一个裸实例，或者干脆用浏览器开
`http://127.0.0.1:7911/`，看到的都是同一份设计系统。

## 2. 启动时序

```
app.whenReady
 ├─ Menu.setApplicationMenu(null)                 main.js:477
 ├─ webRequest 字体长缓存兜底                      main.js:480
 ├─ createWindow()                                main.js:488
 │    ├─ new BrowserWindow(默认 + frameOpts)      main.js:300   show:false
 │    │    webPreferences: contextIsolation:true / nodeIntegration:false
 │    │                    additionalArguments: --hollow-art=? --hollow-vt=?
 │    ├─ dom-ready  → insertCSS(chrome.css, user-author-override)   main.js:343
 │    │               （艺术层若 preload 已挂则跳过，见 main.js:348）
 │    ├─ did-finish-load → executeJavaScript(inject.js) + art.js     main.js:372
 │    └─ loadURL(splash data:URL)                 main.js:390
 └─ listen(静态服务器) → 成功后 260ms 才 loadURL(CFG.url)   main.js:489
```

三条时序决定别当巧合：

1. **`chrome.css` 在 `dom-ready`，`inject.js` 在 `did-finish-load`**。
   CSS 早一帧是为了不闪裸页面；JS 晚一点是因为它要补的浮窗、开关得等页面画完才量得准。
2. **艺术层 CSS 的主通道在 preload，不在主进程**。
   跨文档 View Transition 的新页快照拍在 `load` 那一刻，`dom-ready` 实测已经在快照之后——
   晚挂的背景会在淡入结束后才浮现，看着像刷新了一下。preload 在文档创建时就在场，
   等 `<html>` 出现立刻递进主世界（[preload.js:40](../host/preload.js#L40)，注释说明等 `body` 会和快照踩线）。
   主进程那条（[main.js:348](../host/main.js#L348)）只是**兜底**，先探测 `#hollow-art-css` 在不在，
   在就整段跳过——所以两处重复注入是安全的：`art.js` 自带 `__artBooted` 闸门。
   ⚠ 清单是**两份**（[main.js:46](../host/main.js#L46) 与 [preload.js:28](../host/preload.js#L28)），加一个 css 必须同时改。
3. **splash 只停 260ms**。它是「程序在运行」的证明，不是流程里的必经站点；
   真让它等页面就绪，等于把启动时间挂在一个可能起不来的服务上。

## 3. 两档外壳

| | `frameless`（默认） | `overlay` |
| --- | --- | --- |
| Electron 侧 | `frame:false`（[main.js:192](../host/main.js#L192)） | `titleBarStyle:'hidden'` + `titleBarOverlay`（[main.js:194](../host/main.js#L194)） |
| 三颗钮 | 我们画：`.hollow-lamps` 挂在页面 `header.pbar` 右端 | 系统画（Win11 的 Snap 布局、悬停预览都在） |
| 钮的颜色 | 跟着配色方案（走 `--pw-*`） | 每次换方案后用 IPC 喂给 `setTitleBarOverlay` |
| 右端留白 | 10px | 现量 `env(titlebar-area-width)`，退 148px（[inject.js:131](../chrome/inject.js#L131)） |
| 拖窗 | `header.pbar` = drag 区，交互件逐个 `no-drag` | 同上 |
| 适合 | 想要窗控也参与设计的程序 | 舍不得系统右键标题栏菜单的人 |

两档共同的前提是：**不新造标题栏，直接把页面自己的 `header.pbar` 拿来当**。
它本来就自绘（字体、圆角、配色全在设计系统里），再叠一条会出现「两条栏打架」。
所以 `chrome.css:15` 把 `header.pbar` 设成拖区，`chrome.css:22` 又把里面每一个可交互件
显式放成 `no-drag`——`-webkit-app-region: drag` 会吞掉子元素点击，**漏一个就点不动**。
这条清单要随组件一起维护（新增浮层挂在顶栏里就得补进去，`.more/.mpop` 就是这么进去的）。
同理，`frameless` 没有系统标题栏，**双击顶栏 = 最大化/还原** 这条系统习惯得注入层自己补上：
监听顶栏 `dblclick` 调 `toggleMaximize`，交互件（`button/a/input/select/textarea/.pseg/.more/.mpop/.hollow-lamps`）
排除在外（[inject.js:394](../chrome/inject.js#L394)）——那份排除清单与上面 `no-drag` 清单同一套，一起维护。

`overlay` 档的改色没有现成事件覆盖所有入口，所以三管齐下（[inject.js:188](../chrome/inject.js#L188)）：
`hollow-theme-change` 事件 + 盯 `<html>` 的 `class`/`data-apple-mode` 的 MutationObserver +
1200ms 低频兜底，统一走 60ms 防抖。颜色是从 CSS 变量**实测**出来的：
`--pw-canvas/--pw-panel/--pw-ink` 各塞进一块 1px 探针解析成实色再按顶栏渐变配比混（[inject.js:148](../chrome/inject.js#L148)）。
直接读 `background-color` 会得到透明——顶栏是玻璃 + 渐变，那样算出来的三颗钮是纯黑。
混色的完整配比（[inject.js:156](../chrome/inject.js#L156)）：栏本身不透明（α ≥ 0.97）直接用它；
玻璃栏取 `panel × 0.92 + canvas`；都没有才拿 `background-color` 与 canvas 做 alpha 合成。
符号色对比不足 3.2:1 就弃用墨色、按亮度取纯黑/纯白（[inject.js:164](../chrome/inject.js#L164)）；
高度取 `max(28, 顶栏实测 || 48)`；三元组（色/符号/高）没变就不发 IPC，不惊动主进程。

## 4. IPC 契约

页面唯一能碰宿主的门是一个 `invoke`，通道固定 `host:win`，op 走**双侧白名单**：

- 页面侧 [preload.js:80](../host/preload.js#L80)：12 个 op，不在表里直接 reject。
- 主进程侧 [main.js:441](../host/main.js#L441)：查 `ops` 表，未知 op 抛错。

为什么不干脆开 `nodeIntegration`：页面是本地服务发出去的，将来仍可能被手机/别的机器访问；
页面里任何一段文案变成可执行内容时，`nodeIntegration` 就是本机代码执行权限（[preload.js:3](../host/preload.js#L3)）。
`contextIsolation:true + nodeIntegration:false`，页面永远拿不到 `require`/`fs`（[main.js:310](../host/main.js#L310)）。

| op | 参数 | 返回 | 备注 |
| --- | --- | --- | --- |
| `minimize/maximize/unmaximize/toggleMaximize/close` | — | — | 窗控 |
| `isMaximized` | — | bool | 页面初始态 |
| `bounds` / `workArea` | — | rect | 需要摆浮层时用 |
| `setOverlay` | `{color,symbolColor,height}` | bool | 只在 overlay 档有效；`height` 缺省回落 `CFG.barH` |
| `pickDir` | `{title,defaultPath}` | 路径字符串 / null | 原生目录选择器；缺省标题「选择目录」，对话框带 `createDirectory`。**返回的是字符串，不是对象** |
| `revealPath` | 路径 | `{ok,mode}`/`{error}` | **限制在本程序目录内**，见下 |
| `info` | — | 见 [main.js:433](../host/main.js#L433) | `{mode,barH,port,url,base,webRoot,electron,chrome,gpu}`；含 GPU 特性表，排「动效卡」先看这里 |

`revealPath` 的判据是 `path.resolve(p)` 必须落在 `BASE` 之下（[main.js:425](../host/main.js#L425)）。
不做这层判断，它等于给页面一条「任意路径 → 打开资源管理器」的通道。
命中之后的分岔：目录 → `shell.openPath`（`mode:'folder'`），文件 → `shell.showItemInFolder`（`mode:'select'`）；
路径不存在返回 `{error}`，不会静默。

主进程 → 页面只有一个推送口：`host:max`（最大化状态变了，中间那颗钮的图标要换），
页面侧对应 `HollowHost.onMaxChanged`，返回取消订阅的函数。

除 `invoke` 与订阅口外，`HollowHost` 上只再多出三个布尔：`isHost / art / vt`
（[preload.js:74](../host/preload.js#L74)）——主进程经 argv 带过来的回退开关结论，页面**只读不可改**：
设置页那两颗「艺术层 / 跨页转场」胶囊读的就是这两个当前生效值；改了要重启才作数，所以界面上只给读数不给开关。

页面**不直接**用 `HollowHost`：`inject.js:344` 把能力转成 `PW.isHost / PW.pickDir / PW.revealExport`
递到手上。这样同一份页面代码在没有宿主的浏览器里也能跑，最多是原生对话框退化成一条 toast。

## 5. 内置静态服务器

`main.js:146` 那个 `http.createServer` 就是模板的全部后端——**没有 Python、没有子进程、没有数据库**。
只读 `web/`，只接 `GET`/`HEAD`（其余方法一律 405，[main.js:147](../host/main.js#L147)）。
起窗即就绪，`npm start` 之后不需要任何别的东西。

| 口径 | 实现 | 为什么 |
| --- | --- | --- |
| 无后缀路由 | `/gallery` → 依次试 `web/gallery`、`web/gallery.html`、`web/gallery/index.html`（[main.js:121](../host/main.js#L121)）；根路径 `/` 直接当 `index.html`（[main.js:127](../host/main.js#L127)） | 页面里写 `href="/gallery"`，将来换真后端不用改链接 |
| HTML/CSS/JS = `no-store` | [main.js:163](../host/main.js#L163) | 改完文件刷新即生效，模板的开发体验优先 |
| 字体/图片 = 7 天 + `immutable` | 同上行（`LONG_CACHE`，定义在 [main.js:119](../host/main.js#L119)） | 中文字体几 MB，不缓存则每切一次页重下一遍 |
| 越界防护 | 先 `decodeURIComponent`（解不出直接 null）、路径含 NUL 判死，再 `path.resolve` 后判 `startsWith(root + sep)`（[main.js:123](../host/main.js#L123)） | 静态服务最常见的两个洞：目录穿越与编码绕过；字符串比较挡不住 `..\web2` 这种能把前缀比过去的写法 |
| 端口占用 | 往后 +1 重试，最多 9 次（共试 10 个端口，[main.js:173](../host/main.js#L173)）；实际顺延后 `CFG.url` 会自动改写跟上（[main.js:491](../host/main.js#L491)） | 模板需要同时开 frameless 和 overlay 对比 |
| 健康检查 | `GET /api/ping` → `{ok,name,mode,art,vt}`（[main.js:153](../host/main.js#L153)） | 脚本验收不用解析 HTML；`art/vt` 就是主进程侧的开关结论 |
| 内容策略 | 每页 `<head>` 里一条 CSP meta（紧跟 charset），splash 页同口径自带 | 不给 CSP 的话 Electron 每次启动刷一条「Insecure Content-Security-Policy」告警，模板不该带着噪音出货 |

CSP 的口径值得单说，因为它是**这套分层能成立的副产品**：

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
font-src 'self'; img-src 'self' data:; connect-src 'self';
object-src 'none'; base-uri 'self'; form-action 'none'
```

- `script-src 'self'` 之所以敢这么写，是因为六个页面**没有一行内联脚本**——页内逻辑全在
  `web/assets/pages/<页名>.js`。一旦为省事写内联 `<script>`，这里就得放 `'unsafe-inline'`，
  那条策略等于没上。内联事件（`onclick=`）同理，一个都不用。
- `style-src` 的 `'unsafe-inline'` 是**故意的**：每页那一小段页面级样式、以及 JS 往元素上写
  `style.*`，都走这一条。样式不执行代码，收紧它换不来安全，只会把规范挤回文档里。
- `img-src … data:` 是给注入层的（`chrome/art/20-surface.css` 的噪点用 `data:image/svg+xml`）。
- 注入层不受这条策略约束：`insertCSS` 与 `executeJavaScript` 走的是宿主通道，
  不参与页面的 CSP 判定——所以极光层在开了 CSP 之后照样注入，`/api/ping` 里 `art:true` 就是证据。

⚠ 端口和 `CFG.url` 必须一起改（[main.js:65](../host/main.js#L65) 的注释）：只改端口不改地址，宿主会去 ping 默认端口，
服务其实在别处好好起着，它却干等到超时弹一个模式错误框。`url` 留空则按实际端口自动派生，一般别填。

## 6. 配置与持久化

优先级固定 **命令行 > 环境变量 > `host/config.json` > 默认**（合并逻辑 `pick`：[main.js:60](../host/main.js#L60)）：

| 项 | 命令行 | 环境变量 | `config.json` 键 | 默认 |
| --- | --- | --- | --- | --- |
| 外壳模式 | `--mode=` | `HOLLOW_MODE` | `"mode"` | `frameless` |
| 端口 | `--port=` | `HOLLOW_PORT` | `"port"` | `7911` |
| 页面地址 | `--url=` | `HOLLOW_URL` | `"url"` | `http://127.0.0.1:<port>/` |
| 顶栏高度 | `--barH=` | `HOLLOW_BAR_H` | `"barH"` | `48`（= `pw-components.css` 里 `header.pbar` 的 min-height；inject.js 每次还会量真实高度再校一次） |
| 初始尺寸 | `--width=` / `--height=` | `HOLLOW_W` / `HOLLOW_H` | `"width"` / `"height"` | `1440×880`（先按当前工作区收窄再居中，[main.js:182](../host/main.js#L182)；仅首次启动用，之后以记录的几何为准） |
| 极光层 | `--art=0` | `HOLLOW_ART=0` | `"art"` | 开 |
| 转场 | `--vt=0` | `HOLLOW_VT=0` | `"vt"` | 开 |
| 调试端口 | `--debugPort=` | `HOLLOW_DEBUG_PORT` | `"debugPort"` | 关（填 `9333` 之类即开 CDP `remote-debugging-port`，验收脚本、截屏、抓 console 都靠它） |

[host/config.example.json](../host/config.example.json) 是带逐字段注释的模板：复制成 `host/config.json` 才生效，
它已在 .gitignore 里——本机改动不进仓库，拷到别人机器上也不带过去。

⚠ `pick` 是 `||` 链，config.json 里的 **`false` / `0` / `""` 都按「未设置」落回默认**：
想在这份 JSON 里关艺术层，写 `"art": false` 是关不掉的，得写字符串 `"off"`
（停用判据是值匹配 `0|false|off|no`、不分大小写，[main.js:61](../host/main.js#L61)），或者用环境变量/命令行。
`"url": ""` 与 `"debugPort": 0` 正是靠这条规则表达「留空自动派生 / 不开调试」。

两个回退开关**只动注入层**，不动 `web/`——这是它们存在的意义：视觉出问题时能一步退到裸设计系统。

窗口几何记在 `.profile/<mode>/bounds.json`（[main.js:49](../host/main.js#L49)）：
- 按模式分目录：Electron 的单实例锁跟 userData 路径认，共用一个目录会变成
  「开 frameless 时 overlay 那扇被顶掉」，而模板正需要两档并排。
- 存的是 `getNormalBounds()`（[main.js:233](../host/main.js#L233)）：最大化时记「还原后的矩形」，否则下次开成一个占满屏的普通窗。
- 写入走 `resize`/`move` 的 800ms 防抖，关窗前再直接存一次（[main.js:384](../host/main.js#L384)）——拖一次窗不落十几次盘。
- 读出来先过有效性门槛 `width≥640 && height≥400 && 坐标有限`（[main.js:223](../host/main.js#L223)），
  再判 `clampBounds`（[main.js:204](../host/main.js#L204)）：判据不是「在主屏里」，
  而是「与任一显示器工作区有足够重叠」——副屏拔掉后旧矩形还在，直接应用会把窗开到不存在的坐标。
- 这份记录落在 Electron userData 侧，**不写进 `web/`**：页面不该背窗口的事。

### 程序记忆（`pw-state.js`）

页面侧的持久化全走 localStorage，存哪些键、什么不存，口径定死在
[pw-state.js](../web/assets/pw-state.js)：

| 键 | 内容 | 依据 |
| --- | --- | --- |
| `hollow.ui.<页名>` | 本页的**界面形状**：面板开合、视图、显示档位（角标/列数/区域宽/大小）、滚动位置，外加 `_at` 时间戳 | [pw-state.js:81](../web/assets/pw-state.js#L81) |
| `hollow.ui.last` | `{page, label, at}`——最后动过哪一页 + **当时那句话**（不是页名，别的页开机能直接念出来）+ 时间 | [pw-state.js:82](../web/assets/pw-state.js#L82) |
| `hollow.appearance` | 外观三档 `auto`/`light`/`dark`，默认 auto；按钮点击在循环里走：**白天→黑夜→自动**（[hollow-boot.js:147](../web/assets/hollow-boot.js#L147)），按钮上的字就是当前读数 | [hollow-boot.js:22](../web/assets/hollow-boot.js#L22) |
| `hollow.scheme` | 配色方案 id（`native` + 十套主题包，与 `themes/*.css` 的类名逐字一致）；**非法值一律回 `native`**；口径见 [03 §4](03-color-schemes.md) | [hollow-boot.js:25](../web/assets/hollow-boot.js#L25) |
| `hollow.ui.session` | sessionStorage 里的新会话标记：只有关掉标签重开才播「上次你在…」；同一次使用里切页，状态照样恢复但不吭声 | [pw-state.js:112](../web/assets/pw-state.js#L112) |

存/不存的界线：**存**界面形状；**不存**会改变数据语义的输入（搜索词——开机第一眼「内容怎么少了一半」
是最难查的假故障；表单正文——它们本该有自己的落盘通道）；**不存**模态与浮层——
Apple 原文 *"Avoid showing an alert when your app starts."*，同口径：模态必须由用户动作触发。
开机说话用行内 `PW.banner`（不是 alert、不是弹窗），`last` 超过 **14 天**就不当「上次」推给用户。
明暗切换与方案切换共用同一条 `.theme-anim` 320ms 窗口，且动画类必须在改主题类/data 属性**之前**上——
否则颜色已变、过渡无从起算（[hollow-boot.js:88](../web/assets/hollow-boot.js#L88) 的注释）。

写入时机：`document` 捕获阶段的 `click/change/input/keyup/pointerup/wheel/scroll` 统一触发
`saveLater`，**400ms 合并写**（拖滑条的中途不落盘）；`beforeunload` 与 `visibilitychange→hidden`
当场落一次（后台被系统直接回收时 `beforeunload` 不一定有机会跑）（[pw-state.js:95](../web/assets/pw-state.js#L95)）。
滚动恢复必须等内容画完：`setScroll` 逐帧重试直到真落到目标值，预算 1200ms，画之前写 `scrollTop` 会被夹回 0。
「清掉工作状态」走 `PW.mem.forget()`：删所有已登记页的 `hollow.ui.*` + `last` 然后重开本页
（外观与配色是偏好、不在清除范围；选择重开而不是当场逆向复原——复原要做一套与 `apply` 对称的
「恢复默认」，每加一个可记忆项就多一处会漏，[pw-state.js:155](../web/assets/pw-state.js#L155)）。

⚠ localStorage 按 **origin（含端口）** 隔离：两档外壳同时开时后起的那台端口顺延，
两边的程序记忆互不相通——这是浏览器规则，不是模板设定。
页面怎么挂一个新的可记忆项，见 [05 §1](05-extend.md)。

## 7. 失败面（模板该背的责任）

| 情况 | 表现 | 位置 |
| --- | --- | --- |
| 端口全被占 | splash 停在「本地静态服务起不来」，红环不转 | [main.js:490](../host/main.js#L490) |
| 页面不在宿主里（浏览器） | 注入层第一行 return，自绘栏/极光全无，页面完整可看 | [inject.js:23](../chrome/inject.js#L23) |
| 注入脚本自己抛错 | 只写 `__HOLLOW_DIAG.err`，不拖垮页面 | [inject.js:34](../chrome/inject.js#L34) |
| 顶栏没等到 | 8 秒后放弃并记 `barFound:false`，设置页读数会明说 | [inject.js:382](../chrome/inject.js#L382) |
| 页面重画顶栏抹掉灯 | MutationObserver 盯 `childList`，不信任任何一次渲染，掉了就补 | [inject.js:390](../chrome/inject.js#L390) |
| 外部链接 | 非同源一律 `shell.openExternal` + deny | [main.js:375](../host/main.js#L375) |
| 字体没自托管成功 | 回落到 `system-ui/-apple-system`，排版仍成立 | [web/assets/fonts/selfhost.css](../web/assets/fonts/selfhost.css) |

`window.__HOLLOW_DIAG` 是给总览页那张「宿主读数」表用的：模式、灯数、留白来源、
overlay 配色、几何、注入层报错。排查「动效卡」「配色不跟」两类问题先看它和 `info.gpu`，别猜。

## 8. 下一步

- 要改视觉 → [02-design-system.md](02-design-system.md)
- 要加/换配色 → [03-color-schemes.md](03-color-schemes.md)
- 要改动画 → [04-motion.md](04-motion.md)
- 要加页面、接真后端、打包 → [05-extend.md](05-extend.md)
