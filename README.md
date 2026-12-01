# hollow-app

一个**空壳**桌面程序模板：Electron 外壳 + 一套 Apple 风格设计系统 + 一层可关掉的极光皮肤。
里面没有任何业务内容——页面是空的，按钮点了也不干活。留下的只有四件事的实现与规范：
**怎么摆、怎么按、怎么动、怎么配色**。

拿它开新项目时，把 `web/` 里的五个样例页换成你的页，外壳和设计系统照用。

## 三十秒跑起来

```powershell
npm install          # 只装 electron（devDependency）
npm start            # frameless 档：整窗自绘，含三颗灯
npm run start:overlay # overlay 档：窗控交给系统，颜色仍跟配色
npm run start:plain  # 关掉极光层与转场，看裸设计系统长什么样
```

不想装依赖也可以：`node host/main.js` 起内置静态服务器，浏览器直接开
`http://127.0.0.1:7911/`——页面在纯浏览器里永远能看，注入层只是不出现。

改完任何东西跑一次自检，四道门全绿才算完：

```powershell
npm run check          # 门1~3：页面能否解析 / token 有无定义 / 注入层有没有死选择器
npm run start:debug    # 另开终端：带 CDP 起实例（9333）
npm run pixcheck       # 门4：截屏解真实像素，按最差面簇卡对比度地板（越线 exit 1）
```

## 五层结构

| 层 | 位置 | 负责什么 | 改它之前先看 |
| --- | --- | --- | --- |
| host | [`host/`](host/) | 窗口、生命周期、极窄 IPC 白名单、内置静态服务器 | [docs/01-architecture.md](docs/01-architecture.md) |
| chrome | [`chrome/`](chrome/) | 运行时注入：窗控、标题栏配色、极光艺术层 | docs/01 + [docs/04-motion.md](docs/04-motion.md) |
| token | [`web/assets/apple-tokens.css`](web/assets/apple-tokens.css) | 裸值 + 溯源标记 | [docs/02-design-system.md](docs/02-design-system.md) |
| 组件 | [`web/assets/pw-*.css`](web/assets/) | 基座 → 组件语言 → 页面版式 | docs/02 |
| 页面 | [`web/*.html`](web/) | 五个样例页 + 每页一小段页面级样式 + 每页一个 [`assets/pages/*.js`](web/assets/pages/) | docs/02 + [docs/05-extend.md](docs/05-extend.md) |

## 样例页 = 规范本身

每个规范数字都写在页面上、且能当场看到效果。不是文档配截图，是**文档就是可运行的页面**。

| 页 | 地址 | 内容 |
| --- | --- | --- |
| 总览 | `/` | 三层结构表 + 宿主实时读数（模式、GPU、注入层诊断） |
| 控件 | `/gallery` | 按钮 9 种角色 × 6 种状态、芯片、分段、页签、开关、输入、滑条、列表、抽屉、浮层菜单、提示层、文字版式档、图标全集、热区与无障碍 |
| 动效 | `/motion` | 四档时长、四条曲线、弹簧引擎实测、加载四种说法、入场编排、跨页转场表、反例清单 |
| 配色 | `/themes` | 11 套配色 × 明暗、表面梯子（实时取色）、色的分工、溯源纪律、新增一套的六步清单 |
| 设置 | `/settings` | 外观、两档外壳对比、启动开关优先级、IPC 白名单、静态服务口径、程序记忆 |

配色页和设置页的文字对比度是运行时用探针元素量出来的（WCAG 相对亮度），不是抄的表格。

## 装依赖跑不起来？

`electron` 只是 devDependency。要打成绿色版压缩包：

```powershell
npm run pack                 # 绿色版：源码 + Electron 运行时，解压即双击
npm run pack:src             # 只装源码，对方自己 npm install
```

产物在 `dist/`，解压后双击 `启动.bat` / `启动-overlay.bat` / `启动-纯净.bat` 即可，
不要求对方会命令行（脚本由 `pack.ps1` 生成，见 [docs/05-extend.md 的打包一节](docs/05-extend.md#6-打包)）。

## 文档索引

1. [01-architecture.md](docs/01-architecture.md) — 三层职责、启动时序、两档外壳、IPC 契约、静态服务器
2. [02-design-system.md](docs/02-design-system.md) — token → 基座 → 组件 → 页面的分层，每种组件的规格与约束
3. [03-color-schemes.md](docs/03-color-schemes.md) — 11 套配色的分工模型、明暗档、对比度地板、新增流程
4. [04-motion.md](docs/04-motion.md) — 时长档、曲线、弹簧、跨页转场、极光层、无障碍出口
5. [05-extend.md](docs/05-extend.md) — 加页面 / 加控件 / 接后端 / 换图标 / 打包 / 常见坑

## 授权与第三方

见 [LICENSE.md](LICENSE.md)。要点：本项目代码可自由使用；内嵌字体（Inter、思源黑体）为
SIL OFL 1.1，图标（Lucide）为 ISC。字体与图标的授权文件随包附带，**不要删**。
