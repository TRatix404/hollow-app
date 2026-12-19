# 05 · 拿它开新项目：加页面 / 加控件 / 接后端 / 换图标 / 打包

前几份文档讲"这套东西长什么样"，这一份只讲"你要动手改的时候，改哪几处、按什么顺序、哪里会踩"。
命令与门默认针对 **example** 样例页，shell 的差异会单独写出来。

## 0. 两个程序，先想清楚改哪一个

| 程序 | 目录 | 用途 | 启动 |
| --- | --- | --- | --- |
| **shell** | 仓库根（`web/`、`app.json`） | 新项目基底：只有一页最小首页 | `npm start` |
| **example** | `example/`（`example/web/`、`example/app.json`） | 组件/动效/配色/设置陈列台，可整目录删 | `npm run start:example` |

宿主用 `--app=shell|example`（或环境变量 `HOLLOW_APP`）选程序：页面根取该程序 `web/`，
共享平台文件从根 `web/` 兜底；`.profile/` 与 `logs/` 各自独立，两个程序可同时开。
拿它开新项目时，最省事的是直接改 shell（把 `web/index.html` 换成你的首页、改 `app.json` 与
`web/assets/app-routes.js`）；需要保留样例页对照就改 example 或再建 `<根>/<新id>` 目录。

## 1. 加一个页面

页面清单的**唯一来源**是所在程序的 `web/assets/app-routes.js`（逻辑实现是共享的
`web/assets/hollow-routes.js`）。原来要同步改六处的日子结束了，现在只改两处：

| 步 | 做什么 | 依据 |
| --- | --- | --- |
| 1 | 在程序的 `web/` 放一个 HTML：从 [example/web/blank.html](../example/web/blank.html) 复制改名 | `<head>` 顺序是规格的一部分：charset + **CSP meta** → 字体 → token → 基座 → 组件 → 配色包 → 页面版式 → **路由声明 / 路由实现** → sprite → boot → 下拉 → 提示层 → 记忆。少 `apple-tokens.css` 全页 token 掉到 `initial`；CSP 挪到 charset 之后失效 |
| 2 | 在程序的 `web/assets/app-routes.js` 的 `routes` 里加一行 | 字段见下；加完 `host` 开屏/站根、顶栏药丸与设置齿轮、程序记忆、`pixcheck` 默认页面都自动认它 |
| 3 | 页面里只写空容器 `<nav class="branchnav pseg" aria-label="页面"><span class="pill" aria-hidden="true"></span></nav>`，并在 `</body>` 前、页面脚本之前加载 `/assets/pages/nav.js` | 条目由 `pages/nav.js` 从路由表生成；跳转/药丸/键盘可达仍归 `hollow-boot.js` 与 `art.js`。**不要手抄** `<a data-nav>`，门5 会拦 |
| 4 | 页面脚本放 `<程序>/web/assets/pages/<新页>.js`（无内联 `<script>`、无 `onclick=`） | `script-src 'self'` 一旦为内联让步就等于没上；`check.js` 门1 与门1b 会查内联与作用域 |
| 5 | 脚本末尾调 `PW.bootPage()`；需要记住界面形状就传 `collect/apply` | 药丸定位、`PW.mem.init/greet`、滚动恢复都在平台层，页面不再各写一份 |
| 6 | 跑 `npm run check` 与 `npm run test` | 门5 断言磁盘页面 == 路由表、脚本加载顺序、`nav.js` 规则 |

路由字段：

| 字段 | 必填 | 含义 |
| --- | --- | --- |
| `id` | 是 | 页名：`hollow.ui.<id>` 的键、门4 报告里的页名；全表唯一 |
| `url` | 是 | 站内地址（无后缀）；`html` 必须与之对应（`/` 对 `index.html`） |
| `html` | 是 | 程序 `web/` 下的文件名 |
| `nav` | 否 | 顶栏药丸文案；空字符串 = 不进药丸 |
| `tool` | 否 | 工具页入口（如设置），画成顶栏右侧图标钮，不占药丸 |
| `name` | 否 | 程序记忆里念出来的人话（「上次你在控件样例」） |
| `gate` | 否 | 是否进 `pixcheck` 默认采样 |
| `bare` | 否 | 故意不挂 `nav.js`（占屏/极简页）；shell 首页就是这种 |
| `home` | 全表一行 | 开屏页与站根 `/` 映射的 html |

地址口径：`/新页` 自动映射到该程序 `web/新页.html`，也支持 `/子目录 → web/子目录/index.html`；
程序 `web/` 找不到时再查共享根 `web/`（共享平台资产），站根 `/` 只认程序自己的 home 页。
页名用 ASCII，别指望中文文件名在别人机器上的编码运气。越界防护用 `path.resolve` 后的前缀比较。

新页想带「下次回来还摆好」：`PW.bootPage()` 已经接了滚动位置；其它界面形状用
`PW.bootPage({ collect: () => ({...}), apply: (st) => {...} })` 或在脚本里自己调
`PW.mem.init({collect, apply, label})`——合并写、`last` 键、开机行内提示条全在 `pw-state.js`，
机制见 [01 §6](01-architecture.md)。`apply` 只恢复界面形状；失败只 `console.warn`，不能拖垮整页。

## 2. 加一个控件

**先归层，再动手。** 放错层是这类模板最常见的腐化方式：

| 你要加的东西 | 落点 | 反例 |
| --- | --- | --- |
| 一个裸值（某档字号、某个时长） | [apple-tokens.css](../web/assets/apple-tokens.css) | 写死在组件里 → 换配色时改不动 |
| 一个**角色**（`--pw-panel` 这类"这块面是什么"） | [pw-base.css](../web/assets/pw-base.css) | 把 `#f2f2f7` 直接发到组件里 |
| 跨页复用的形状（按钮、开关、抽屉、进度条） | [pw-components.css](../web/assets/pw-components.css) | 只有一页用却进了公共层 |
| 某一页自己的排版 | 该页 `<style>` | —— |
| 极光层的效果（玻璃、扫光、倾斜） | [chrome/art/](../chrome/art/) | 写进 `web/` → 纯浏览器打开时不该有的东西进了页面 |
| 平台级的小件（每页都会用：配色色卡、页面起手） | [hollow-boot.js](../web/assets/hollow-boot.js) 挂到 `PW.*` | 留在样例层 → 真页变「样例依赖」 |
| 只是陈列台的参考实现 | [example/web/assets/hollow-samples.js](../example/web/assets/hollow-samples.js) | 把平台能力又搬回样例层 |

硬性口径（都在 example 的 `/gallery` 有活样例）：

- 类名跟家族走：`pbtn` / `pseg` / `pchip` / `pmeter` / `pfield` / `pswitch` / `psheet` / `pw-toast` …
  新控件先想清楚属于哪族，别开第六种命名法。
- 热区 ≥ `PW.TAP`(44px)，极端拥挤时底线 `PW.TAP_MIN`(28px)。
- 状态要齐：默认 / hover / active / `:focus-visible` / disabled / 加载中。缺 `:focus-visible` 的控件
  有全局焦点环兜底，但那只是兜底，不是设计。
- 动效只动 `transform` / `opacity` / `background-position`，时长只取 `--pw-dur-*` 四档
  （见 [docs/04](04-motion.md)）。出现 `width` / `height` / `top` 过渡就是错误。
- 文字对底 ≥ 4.5:1、图形 ≥ 3.0:1，用 `HB.contrast` / `HB.resolved`（example 样例层）或
  `npm run pixcheck` 实测，别目测（[docs/03 §5](03-color-schemes.md)）。**hover / 选中态是另一档底，
  要单独量**，地板 4.3；卡外按钮用 `--pw-btn-ink` 那一支（27-contrast §13）。
- 隐藏元素直接写 `hidden` 属性即可（`[hidden]{display:none!important}` 已一次收口）；
  空态用 `.empty`，进度用 `.pmeter`，状态标签用 `.pchip.{gold,good,warn}`。
- 加完把可点的样例摆进 [example/web/gallery.html](../example/web/gallery.html)（格子里只写类名），
  规格值、状态口径与理由写进 [docs/02](02-design-system.md)。

## 3. 接自己的后端（IPC）

页面唯一入口是 `HollowHost.invoke(op, arg)`；宿主侧与页面侧的双白名单**必须同步**，
少一处就会「页面调不到」或「preload 拦下来 / 主进程不认」：

| 处 | 文件 | 干什么 |
| --- | --- | --- |
| 1 | [host/main.js](../host/main.js) `ops` | 加一个键，返回值必须可 JSON 序列化；参数校验在函数里做 |
| 2 | [host/preload.js](../host/preload.js) `ALLOWED` | 加进白名单（真正的安全边界，不在表里直接 reject） |
| 3 | [web/assets/hollow-boot.js](../web/assets/hollow-boot.js) `handHostCaps()` 或 [chrome/inject.js](../chrome/inject.js) `handCapabilities()` | 包成 `PW.xxx` 递给页面；设置类偏好放 `PW.ui`，注入侧能力在 inject 补 |

门5（`scripts/test.js`）会解析两边的键并断言完全一致，不会让它悄悄漂移。
页面侧坚持**只用 `PW.*`，绝不直接碰 `HollowHost`**：同一份页面在没有宿主的浏览器里照样能跑，
最多原生能力退化成一条 toast（`PW.revealExport` 的回退就是示范）。推送给页面走一条通用通道
`host:push`（主进程 `win.webContents.send('host:push', {ch, payload, at})`，页面用
`PW.onPush(ch, fn)` 订阅）；最大化状态用专门的 `host:max` / `onMaxChanged`。

参数校验照 `revealPath` 的写法：路径类操作先 `path.resolve`，再判是否落在允许目录之内，不在就返回错误。
不要把它做成通用 `openPath`；主进程 `ipcMain.handle` 已经先校验 `e.sender === win.webContents`。
不要给页面开 `nodeIntegration`、不要暴露原始 `ipcRenderer`、不要放开 `will-navigate` 与权限闸
（[docs/06](06-open-source-shell-research.md) 里有反例）。

要走 HTTP 也可以：内置静态服务是只读的（非 `GET`/`HEAD` 一律 405），要加路由把分支放在这道闸之前；
或者把 `CFG.url` 指向你自己的本地服务。但注意端口顺延只对内置服务生效，指向外部服务时冲突得自己处理。

## 4. 换图标

| 文件 | 用途 | 改法 |
| --- | --- | --- |
| [scripts/make-icon.js](../scripts/make-icon.js) | 生成 `assets/icon.png`（256×256 RGBA） | 改脚本里的色值与几何，然后 `npm run icon` |
| [web/assets/graphics/mark.svg](../web/assets/graphics/mark.svg) | 页面 favicon、splash 底纹 | 手改。几何和 make-icon.js 保持一致 |
| [web/assets/icons-sprite.js](../web/assets/icons-sprite.js) | 页面 `<use href="#i-x">` 的符号 sprite | 追加 symbol，保留 `i-` 前缀；Lucide 系 ISC，授权见 LICENSE.md |

`splash` 页是 `data:` URL，preload 的注入路径用 `/^https?:$/` 把自己挡在外面——
自己加 `data:`/`file:` 页时别绕过这个判据。

## 5. 换配色

流程在 [docs/03 §7](03-color-schemes.md)。只补两条只有动手才会撞到的：

- 新增主题类必须同时加进 [10-tokens.css](../chrome/art/10-tokens.css) 那条"原生档"的 `:not()` 排除列表，
  否则新方案会同时吃到原生规则。
- 某个方案在信息面上糊字，不要改那个方案的文件——去 [27-contrast.css](../chrome/art/27-contrast.css)
  打 token 补丁（改角色值，不改类）。卡外按钮字不够用 `--pw-btn-ink` 那一节。

## 6. 打包

```powershell
npm run pack                  # shell 绿色版：源码 + Electron 运行时（不含 example/）
npm run pack:src              # shell 源码包
npm run pack:example          # example 绿色版
npm run pack:example:src      # example 源码包
powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -App all -WithElectron
powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -App shell -Out D:\where -NoReveal
```

产物 `dist/hollow-shell-<version>-<时间戳>.zip` / `hollow-example-…zip`。解压出来一层
`hollow-shell/` 或 `hollow-example/`，里面三个双击即用启动器（`启动.bat` / `启动-overlay.bat` /
`启动-纯净.bat`，内容全 ASCII，命令行显式带 `--app=shell|example`；bat 在
`runtime\electron\electron.exe` 与 `node_modules\.bin\electron.cmd` 之间回退）。
`-App shell` 会跳过整个 `example/`；`-App example` 带共享平台与 `example/`。
打完默认在资源管理器里选中产物，`-NoReveal` 可关。

四条口径（[pack.ps1](../scripts/pack.ps1) 头部有原文）：排除物用白名单式目录拷贝；
先拷到 `dist/stage-<app>` 再压缩；`-WithElectron` 时本机没装依赖就明说并退回源码包；
**本文件与它读到的 UTF-8 文本都必须显式处理编码**——`pack.ps1` 必须存成 UTF-8 带 BOM，
读 `package.json` 要 `-Encoding UTF8`（门5 会检查 BOM 与 `-App`）。改完先跑语法门：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File <一个临时 .ps1>   # 用 PSParser::ParseFile 或 Tokenize 检查 scripts/pack.ps1
```

压缩走 `System.IO.Compression.ZipArchive`（正斜杠条目名 + UTF-8 bit 11），不用 `Compress-Archive`
（5.1 会写反斜杠，unzip 会把整条路径当时文件名）。Git Bash 的 Info-ZIP 6.00 不认 bit 11，
列出来是乱码名字，那是那把 unzip 的缺陷，不要为它改打包器。

## 7. 自检：改完必须全绿

```powershell
npm run check                                   # 门1、1b、2、3：静态检查，不开窗口
npm run test                                    # 门5：路由单源/分层/IPC 白名单/脚本卫生
npm run start:debug                             # 另开终端：带 CDP 起 example（9333）
npm run pixcheck                                # 门4：example 像素地板
npm run start:debug:shell                       # 另一终端：带 CDP 起 shell
npm run pixcheck -- --app=shell                 # 门4：shell 首页
```

| 门 | 文件 | 查什么 | 为什么会栽 |
| --- | --- | --- | --- |
| 门1 | `scripts/check.js` | 两程序页面标签配平、禁内联脚本、全部 JS 可解析 | 空页/语法错/内联脚本被 CSP 静默拦掉 |
| 门1b | `scripts/check.js` | 回调引用了只声明在更深作用域的函数（带自检样本） | 初始化整块 ReferenceError，页面看着像没跑 |
| 门2 | `scripts/check.js` | 无回退 `var(--x)` 必须有定义 | 颜色/时长久静默回落到 `initial` |
| 门3 | `scripts/check.js` | `chrome/` 选择器的 class/id/data-* 必须真实存在 | 注入层规则静默失效 |
| 门4 | `scripts/pixcheck.js` | 截真实像素按最差面簇算对比度；`--app=shell\|example` 从各自路由表取页 | 声明值会骗人（半透明、渐变、混色） |
| 门5 | `scripts/test.js` | 路由单源、shell 不依赖 example、app.json、IPC 白名单同步、安全边界、pack/pixcheck 卫生、作用域 | 加页漏登记 / 两份清单漂移 / 打包漏文件 |

门3 判「存在」只认页面侧 HTML/JS 与 `web/**/*.css`，**不含 `chrome/` 自己的 CSS**——
否则注入层写的类会自证存在。在 `chrome/` 里新造一个类、只被注入层引用，门3 会红；要它活就在页面侧
给它真实使用者（`data-tilt` 就是这么被 example 动效页养活的）。

在 Git Bash 里传 `/gallery` 这类参数会被转成 Windows 路径，用 `--pages=gallery`（无前导斜杠）
或 PowerShell/cmd。`pixcheck.js` 也支持 `--pages=` / `--schemes=` / `--port=` / `--base=` / `--out=`。

## 8. 常见坑（每条都对应一次真实返工）

| 坑 | 现象 | 口径 |
| --- | --- | --- |
| 路由脚本加载顺序反了 | `PW.setScheme` 永远只认 native，配色页点不动 | `app-routes.js` → `hollow-routes.js` → `hollow-boot.js`，门5 盯着 |
| 加页只放了 HTML 没进路由表 | 页面能直开但导航/记忆/门4 都不认它 | 路由表是唯一来源；门5 断言磁盘页面 == 路由表 |
| 手抄 `data-nav` 或把 `hollow-samples.js` 当平台层 | 加一页又要改一轮；真页依赖样例文件 | 导航由 `pages/nav.js` 生成；平台能力在 `PW.*` |
| 注入 CSS 里写相对 `url()` | 图片/字体 404 | 注入层一律绝对路径或 `/assets/...` |
| CSS 清单只改一处 | 页面缺一层皮肤或动效关不掉 | `host/main.js` 的 `SKIN_CSS/artCssFiles` 与 `preload.js` 的 `files` 必须同改；皮肤 10/20/27 常驻，30-motion 随开关 |
| 把静态皮肤跟着动效开关一起关 | 关掉极光后按钮字掉到 1.6~4.4，对比度地板失守 | `ui.json` 只决定 30-motion + art.js；`20-surface.css` 让 `body.hollow` 在无 art 时透出画布 |
| `config.json` 写 `"art": false` 关不掉 | 旧版 `||` 链把 false 当没设置 | 现在 `art` 逐层取值再 `off()`；但设置页写过的 `.profile/ui.json` 优先级更高，删掉那个键才回到启动档 |
| 以为自定义属性在使用处替换 | `.elev` 里的 `--pw-*` 取到旧值 | 自定义属性在**声明处**参与替换；包裹层要重新声明 |
| 分段药丸的循环用 `var` | 位移写到最后一个药丸上 | 每轮迭代 `let seg = segs[i], pill = …` |
| `data-*` 单边改名 | CSS 写 `data-hollow-mode`、JS 写 `dataset.tbMode` | 驼峰与 kebab 配对；门3 查 |
| 把 `PW.scheme` 当方法调 | TypeError，boot 后半没挂上 | 它是字符串字段；列表用 `PW.schemeList()` 或 `PW.schemeCards` |
| 页面里直接用 `HollowHost` | 纯浏览器打开整页报错 | 一律走 `PW.*`；无宿主时回退 toast |
| 只改 `--app` 目录名不建 `app.json`/`web/index.html` | 启动打印「找不到程序」并退出 | `resolveApp()` 要求两者齐全；门5 查元数据 |
| 打包给相对 `-Out` | zip 条目名多切/少切一层目录 | `pack.ps1` 已把输出目录转绝对路径；自测看条目第一层 |

## 9. 交付前的最后三件事

1. `npm run check` 与 `npm run test` 全绿。
2. `npm start` 与 `npm run start:example` 各跑一遍，两档外壳/两套程序过一眼；要留证据就带
   `--debugPort=9333` 走 `pixcheck`（`--app=shell` / 默认 example）。
3. `npm run pack` 与 `npm run pack:example` 各出一个绿色包，确认 shell 包里没有 `example/`，
   换台没装依赖的机器双击对应 `启动.bat` 验证。
