# 05 · 拿它开新项目：加页面 / 加控件 / 接后端 / 换图标 / 打包

前三份文档讲"这套东西长什么样"，这一份只讲"你要动手改的时候，改哪几处、按什么顺序、哪里会踩"。
每条都对着本仓库的真实行号，改之前先跳过去看一眼。

## 1. 加一个页面

| 步 | 做什么 | 依据 |
| --- | --- | --- |
| 1 | 复制 [web/blank.html](../web/blank.html)（它连 `<head>`、顶栏、`main` 骨架都是按这套口径摆好的） | 加载顺序是规格的一部分：charset + **CSP meta** → 字体 → token → 基座 → 组件 → 配色包 → 页面版式 → sprite → boot → 下拉 → 提示层 → 记忆 → 样例手。少一行 `apple-tokens.css`，全页 token 掉到 `initial`；CSP 挪到 charset 之后就不生效（meta 策略只管它之后的内容） |
| 2 | 顶栏导航加一项：`<a class="bn" data-nav="/新页">名字</a>` | 跳转由 [hollow-boot.js:404-430](../web/assets/hollow-boot.js#L404) 统一接管（点击 / Enter / Space 都走 `navGo`），页面里**不要**自己写 `onclick` |
| 3 | **已有六页各加同一项**（总览 / 控件 / 动效 / 配色 / 空白 / 设置） | 导航是每页自带一份 `.branchnav` 的，注入层不重写导航——少一页，从那一页就跳不回来了 |
| 4 | 顶层区块直接放 `<main>` 下（只有一个包裹容器时，可以再往里看一层） | [art.js:459-467](../chrome/art/art.js#L459) 的 `collectSections()` 按文档顺序取「main 的直接子块」，只有一块时看它的第一层子节点，**最多 8 块**；`pagereveal` 时逐个打 `hsec1..8`（[:469-476](../chrome/art/art.js#L469)），[30-motion.css:125-133](../chrome/art/30-motion.css#L125) 给 0/45/90/135/180/210/240/270ms 的延迟，**第 9 块起不再加延迟**。区块数就是入场编排的档数：整页只有一块 = 没有 stagger |
| 5 | 页面级样式写在本页 `<style>` 里；页面脚本放 `web/assets/pages/<新页>.js` | `pw-components.css` 只放跨页复用的东西；只有一页用的版式进了公共层，就是下一份"死选择器"的产地。脚本**不写内联 `<script>`**：六页的页内逻辑都在这目录里，因为 `script-src 'self'` 一旦为内联让步成 `'unsafe-inline'`，这条策略就等于没上——样式可以 inline（不执行代码），脚本不行 |
| 6 | 在 `pw-state.js` 登记这一页：`URL_OF` / `NAME_OF` 各加一项，`pageNow()` 里**在末尾**补一条 `/\/新页/` 分支 | [pw-state.js:43](../web/assets/pw-state.js#L43)：页名都是「包含」判据，将来加同名片段的新页必须往下加，加错顺序会被先匹配的分支吃掉。不登记 = 这一页没有程序记忆，「上次你在…」的跳转表里也没有它 |
| 7 | 跑 `npm run check` | 见 §7 |

地址口径：`/新页` 自动映射到 `web/新页.html`，也支持 `/子目录` → `web/子目录/index.html`
（[main.js:121-140](../host/main.js#L121) 的 `resolveTarget`）。页名用 ASCII，别指望中文文件名在
别人机器上的编码运气。越界判据用的是 `resolve` 后的前缀比较，不是字符串比较——自己加路由时照这个抄。

要让新页带上「下次回来还摆好」：页面脚本末尾调 `PW.mem.init({collect, apply})`（可选 `label`/`page`）
给一对「收 / 恢复」函数即可——合并写、`last` 键、开机 banner 全由 `pw-state.js` 统一管，机制见
[01 §6](01-architecture.md)。`apply` 里只恢复界面形状；恢复失败 `greet` 只 `console.warn`，
不能让一条坏记忆把整页拖成空白。

## 2. 加一个控件

**先归层，再动手。** 放错层是这类模板最常见的腐化方式：

| 你要加的东西 | 落点 | 反例 |
| --- | --- | --- |
| 一个裸值（某档字号、某个时长） | [apple-tokens.css](../web/assets/apple-tokens.css) | 写死在组件里 → 换配色时改不动 |
| 一个**角色**（`--pw-panel` 这类"这块面是什么"） | [pw-base.css](../web/assets/pw-base.css) | 把 `#f2f2f7` 直接发到组件里 |
| 跨页复用的形状（按钮、开关、抽屉） | [pw-components.css](../web/assets/pw-components.css) | 只有一页用却进了公共层 |
| 某一页自己的排版 | 该页 `<style>` | —— |
| 极光层的效果（玻璃、扫光、倾斜） | [chrome/art/](../chrome/art/) 四个 css | 写进 `web/` → 纯浏览器打开时不该有的东西进了页面 |

硬性口径（都在 `/gallery` 有活样例）：

- 类名跟家族走：`pbtn` / `pseg` / `pchip` / `pfield` / `pswitch` / `psheet` / `pw-toast` …
  新控件先想清楚属于哪族，别开第六种命名法。
- 热区 ≥ `PW.TAP`(44px)，极端拥挤时底线 `PW.TAP_MIN`(28px)（[hollow-boot.js:369](../web/assets/hollow-boot.js#L369)）。
- 状态要齐：默认 / hover / active / `:focus-visible` / disabled / 加载中。缺 `:focus-visible` 的控件
  有 [themes.css:121](../web/assets/themes/themes.css#L121) 的全局键盘焦点环兜底，但那只是兜底，不是设计。
- 动效只动 `transform` / `opacity` / `background-position`，时长只取 `--pw-dur-*` 四档
  （见 [docs/04 §1](04-motion.md)）。出现 `width` / `height` / `top` 过渡就是错误。
- 文字对底 ≥ 4.5:1、图形 ≥ 3.0:1，用 `Hollow.contrast` / `Hollow.resolved` 现场量，别目测
  （[docs/03 §5](03-color-schemes.md)）。**hover / 选中态是另一档底，要单独量**，地板 4.3（见 [02 §5 第 8 条](02-design-system.md)）。
- 加完把可点的样例摆进 [web/gallery.html](../web/gallery.html)（格子里只写类名），**规格值、状态口径和选用理由写进
  [docs/02-design-system.md](02-design-system.md)**——页面负责让人点得着，文档负责说清为什么是这个值。
  只留在代码里的规范，下一个人既看不见也不会遵守。

## 3. 接自己的后端（IPC）

三处**必须同时改**，少一处就是"页面调不到"或"preload 拦下来"：

| 处 | 文件 | 干什么 |
| --- | --- | --- |
| 1 | [main.js `ops`](../host/main.js#L395) | 加一个键，返回值必须可 JSON 序列化 |
| 2 | [preload.js `ALLOWED`](../host/preload.js#L80) | 加进白名单——这里是真正的安全边界，`invoke(op)` 不在表里直接 reject |
| 3 | [inject.js `handCapabilities()`](../chrome/inject.js#L344) | 把它包成 `PW.xxx` 递给页面 |

第 3 步是这套模板的立场：**页面只用 `PW.*`，绝不直接碰 `HollowHost`**。这样同一份 `web/` 在
没有宿主的普通浏览器里照样能跑，最多是拿不到原生对话框（`handCapabilities` 里那条
`PW.revealExport` 回退就是示范：给一个说得过去的 toast，而不是抛错刷屏）。

参数校验照 `revealPath` 的写法（[main.js:421-431](../host/main.js#L421)）：路径类操作先
`path.resolve`，再判是否落在 `BASE` 之内，不在就返回错误。**别把它当通用 `openPath` 用**——
那等于给页面一条任意路径的通道。推送类事件照 `host:max` 一条通道一个订阅口（[preload.js:87](../host/preload.js#L87)），
不要为每个功能开一个新 channel。

要走 HTTP 而不是 IPC 也行：模板刻意**没有任何业务后端**，要么在 `main.js` 的静态服务里加一条路由
（目前非 `GET`/`HEAD` 一律 405，加分支放在这道闸之前，[main.js:147](../host/main.js#L147)），
要么把 `CFG.url` 直接指向你自己的服务——跨页转场与注入层都不用改（注入层只认 `http(s)` 协议与顶栏 DOM）。
但记住端口顺延那一手：只有内置服务被占用时 `CFG.url` 会被自动改写，指向外部服务时端口冲突就得自己处理。

## 4. 换图标

| 文件 | 用途 | 改法 |
| --- | --- | --- |
| [scripts/make-icon.js](../scripts/make-icon.js) | 生成 `assets/icon.png`（256×256 RGBA，窗口/任务栏） | 改脚本里的色值与几何，然后 `npm run icon`。零依赖：PNG 只有 IHDR+IDAT+IEND，压缩走内置 zlib |
| [web/assets/graphics/mark.svg](../web/assets/graphics/mark.svg) | 页面 favicon、splash 底纹 | 手改。**几何要和 make-icon.js 保持一致**（圆角底板 + 空心环 + 中心点），否则窗口图标和标签页图标对不上 |
| [web/assets/icons-sprite.js](../web/assets/icons-sprite.js) | 90 个 `<symbol>`，页面 `<use href="#i-x">` 引用 | 加图标往里追加 symbol，命名保留 `i-` 前缀；Lucide 系 ISC 授权，见 LICENSE.md |

`splash` 页是 `data:` URL，注入层的两条路径都用 `/^https?:$/` 把自己挡在外面
（[preload.js:24](../host/preload.js#L24)、[:60](../host/preload.js#L60)）。自己加 `data:`/`file:` 页时
**别绕过这个判据**，那是在给非 HTTP 文档塞皮肤。

## 5. 换配色

流程在 [docs/03 §7](03-color-schemes.md)（六步，缺一不可）。这里只补两条只有动手才会撞到的：

- 新增主题类必须同时加进 [10-tokens.css:108](../chrome/art/10-tokens.css#L108) 那条"原生档"的
  `:not()` 排除列表，否则新方案会同时吃到原生规则。
- 某个方案在信息面上糊字，不要改那个方案的文件——去 [27-contrast.css](../chrome/art/27-contrast.css)
  打 **token 补丁**（改 `--pw-gold` 这类角色值，不改类）。原因见 docs/03 §6。

## 6. 打包

```powershell
npm run pack                                          # 绿色版：连运行时一起带，解压即点（需先 npm i）
npm run pack:src                                      # 源码包（对方自己 npm install）
powershell -ExecutionPolicy Bypass -File scripts/pack.ps1 -Out D:\where   # 换输出目录
```

产物 `dist/hollow-app-<version>-<时间戳>.zip`，解压出来是一层 `hollow-app/`，里面三个双击即用的
启动器（`启动.bat` / `启动-overlay.bat` / `启动-纯净.bat`，ASCII 编码，bat 内部自动在
`runtime\electron\electron.exe` 和 `node_modules\.bin\electron.cmd` 之间回退），打完直接在
资源管理器里选中它。

四条口径都是踩过坑定的（[pack.ps1](../scripts/pack.ps1) 头部有原文）：排除物用白名单式目录拷贝
（`Compress-Archive -Exclude` 对目录不生效，曾经把几百 MB 的 `node_modules` 整个塞进去）；先拷
`dist/stage` 再压缩（控制 zip 里的顶层目录名）；`-WithElectron` 时本机没装依赖就明说并退回源码包，
**不许静默少东西**；**本文件与它读到的每个 UTF-8 文本都要显式处理编码**——PowerShell 5.1 不认无
BOM 的 UTF-8，按 GBK 解码后中文字节会吞掉配对的引号，`pack.ps1` 少了 BOM 是连语法都过不去，
`package.json` 少了 `-Encoding UTF8` 是 `ConvertFrom-Json` 报"未终止字符串"、脚本只建了目录就退出、
`dist/` 里一个 zip 都没有。改完脚本先跑一遍语法门再谈打包：

```powershell
powershell -NoProfile -Command '$e=$null;[void][System.Management.Automation.PSParser]::Tokenize((Get-Content -Raw scripts\pack.ps1),[ref]$e); "errors=$($e.Count)"'
```

压缩走 `System.IO.Compression.ZipArchive` 而不是 `Compress-Archive`：后者在 5.1 里把条目名写成
`hollow-app\scripts\...` 这种反斜杠——资源管理器认，`unzip` 却警告 "appears to use backslashes as
path separators" 并把整条路径当成一个文件名落在当前目录。包内条目名是 UTF-8 且置了 bit 11
（中央目录 `flags=0x800`，三条启动器实测），资源管理器 / 7-Zip 解出来就是 `启动.bat`；
**Git Bash 自带的 Info-ZIP 6.00 无视这个标志位**，按 CP437 解名字会显示成 `ÕɻÕè¿.bat`——
那是那把 unzip 的缺陷，不要为它改打包器，也不要拿它的输出当验收。

## 7. 自检：改完必须全绿

```powershell
npm run check                                   # 门1~3：静态三道门，不开窗口
npm run start:debug                             # 另开一个终端：带 CDP 起实例（9333）
npm run pixcheck                                # 门4：像素地板，越线即 exit 1
```

[scripts/check.js](../scripts/check.js) 三道门（逻辑来自开发期三个 `.tmp` 探针，已固化）：

| 门 | 查什么 | 为什么会栽 |
| --- | --- | --- |
| 门1 | 五个页的内联 `<script>` 能被 `vm` 编译；结构标签配平；所有 `.js` 可解析 | 改页面手滑漏一个 `}`，浏览器只给你一片空白 |
| 门2 | CSS 里 `var(--x)` 若没写回退值，`--x` 必须真的在某处定义过（`setProperty('--x')` 也算） | 漏一个定义 = 那一档颜色/时长静默回落到 `initial`，最难查 |
| 门3 | `chrome/` 里每条选择器引用的 class/id 必须真实存在；`[data-x]` 必须有人写过 | 注入层是"照着某个 DOM 写的"，DOM 一改，规则不报错、只静默失效 |

[scripts/pixcheck.js](../scripts/pixcheck.js) 是门4：它不读声明值，而是让实例自己截图、解 PNG、
按面簇算真实对比度（口径全在 docs/03 §6 第 5/10 条）。默认查 `/gallery` + `/motion` × 11 方案 ×
明暗 = 44 格，`--pages=` / `--schemes=` / `--port=` / `--out=` 可收窄，明细默认落 `.tmp/pixcheck.json`。
四条防骗口径（关掉动画、回读方案、主簇 vs computed bg、只量字身带）都写在文件头上，改探针前先读它。

⚠ 在 Git Bash 里传 `/gallery` 这种参数会被转成 Windows 路径（导航直接报 invalid URL），
要么 `MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' node scripts/pixcheck.js --pages=/gallery`，
要么用 PowerShell / cmd。

门3 判"存在"的来源是 `web/**` 的 HTML/JS **加上 `web/**/*.css` 的类名**——刻意**不含 `chrome/` 自己的
CSS**。否则注入层写的类会自证存在，死选择器永远查不出来。所以：在 `chrome/` 里新造一个类、
只被注入层引用，门3 会红。这是设计，不是 bug——要它活，就在页面侧给它一个真实使用者。

## 8. 常见坑（每条都对应一次真实返工）

| 坑 | 现象 | 口径 |
| --- | --- | --- |
| 注入 CSS 里写相对 `url()` | 图片/字体 404 | 注入层的相对路径基准不是页面目录，一律写绝对路径或 `/assets/...` |
| `ART_CSS` 清单只改一处 | 页面**完全没皮肤**，而不是缺一层 | [main.js:46](../host/main.js#L46) 与 [preload.js:28](../host/preload.js#L28) 是同一份清单、同一顺序，**两处同改** |
| `config.json` 只改 `port` 不改 `url` | `/api/ping` 打到旧端口，页面显示"宿主没接上" | 要么两个都改，要么 `url` 留空让它按端口生成 |
| `config.json` 写 `"art": false` 想关艺术层 | **关不掉**：皮肤与转场照旧 | `pick` 是 `\|\|` 链，JSON 里的 `false`/`0`/`""` 按未设置落回默认（[main.js:60](../host/main.js#L60)）。要么写字符串 `"off"`，要么用 `HOLLOW_ART=0` / `--art=0`。⚠ `config.example.json` 注释里"false 或 0 即停用"与实际行为不符 |
| 以为自定义属性在使用处替换 | `.elev` 里的 `--pw-*` 取到旧值 | 自定义属性在**声明处**参与替换：包裹层要重新声明一遍 `--pw-*` |
| 分段药丸的循环用 `var` | 位移写到最后一个分段的药丸上 | 每轮迭代要独立绑定 → `let seg = segs[i], pill = …`（[hollow-boot.js:304-320](../web/assets/hollow-boot.js#L304)）。闭包读的是变量当前值，不是声明时的值 |
| `data-*` 单边改名 | CSS 写 `data-hollow-mode`、JS 写 `dataset.tbMode` → 皮肤静默失效 | 驼峰与 kebab 必须配对；门3 的 `data-*` 检查就是为这条加的 |
| 把 `PW.scheme` 当方法调 | `TypeError`，且 boot 后半没挂上 | 它是**字符串字段**（`apply()` 每次同步）；列表用 `PW.schemeList()` |
| 在页面里直接用 `HollowHost` | 纯浏览器打开整页报错 | 一律走 `PW.*`，宿主能力在 `inject.js` 交接（§3） |
| 重命名标识符只改带连字符的 | `dataset.tbMode` / `__TBHOST_DIAG` 这类漏网 | 批量改名后必须 grep 驼峰残体，再跑 `npm run check` |

## 9. 交付前的最后三件事

1. `npm run check` 全绿。
2. `npm start` 跑一遍，五个页 × 11 套配色 × 明暗档过一眼；要留证据就把 `debugPort` 填上走 CDP 截屏
   （[docs/01 §6](01-architecture.md)）。
3. `npm run pack -- -WithElectron` 出一个绿色压缩包，换台没装依赖的机器双击 `启动.bat` 验证。
