# hollow-app

一个仓库，**两个程序**：

- **shell（空程序 / 外壳）**：最小可跑的桌面基底——Electron 外壳 + 一套 Apple 风格设计系统 +
  一层可开关的极光皮肤 + 一页空白起手。拿去开新项目时只改 `web/` 与 `app.json`。
- **example（样例程序）**：这套设计系统与运行时能力的陈列台（总览 / 控件 / 动效 / 配色 / 空白 / 设置）。
  `example/` 整目录删掉不影响 shell。

两者共用 `host/`、`chrome/` 与根 `web/assets/` 里的设计系统；各自有独立的 `.profile/` 与 `logs/`，
可以同时跑。

## 三十秒跑起来

```powershell
npm install            # 只装 electron（devDependency）
npm start              # shell（frameless）
npm run start:example  # example（frameless）
npm run start:overlay          # shell 的 overlay 档（窗控交给系统）
npm run start:example:overlay  # example 的 overlay 档
npm run start:plain            # shell 关极光层与转场，看裸设计系统
npm run start:example:plain
```

不想装依赖也可以：`node host/main.js --app=shell` 或 `--app=example` 只起内置静态服务器，
浏览器直接开打印出来的 `http://127.0.0.1:7911/`——页面在纯浏览器里永远能看，注入层只是不出现。

改完任何东西跑一次自检，门全绿才算完：

```powershell
npm run check          # 门1~3：页面/内联脚本、脚本作用域、token、注入层死选择器
npm run test           # 门5：路由单源、两程序分层、IPC 白名单、打包/门脚本卫生
npm run start:debug    # 另开终端：带 CDP 起 example（9333）
npm run pixcheck       # 门4：截屏解真实像素，按最差面簇卡对比度地板（越线 exit 1）
npm run pixcheck -- --app=shell   # 空壳页面同样过像素门（先起 start:debug:shell）
```

## 结构

```
hollow-app/
├── app.json                  shell 程序元数据（id / name / title / appId）
├── host/                     共享宿主：窗口、生命周期、IPC 白名单、静态服务器、日志
├── chrome/                   共享注入层：窗控、标题栏配色、极光层（静态皮肤 + 动效）
├── web/                      shell 的页面根（同时是平台资产兜底根）
│   ├── index.html            面板（空面板）
│   ├── controls.html         控件（空按钮与空控件）
│   ├── blank.html            空白页
│   ├── settings.html         设置
│   └── assets/               apple-tokens → pw-base → pw-components → hollow-pages → themes/
│                             路由核心 hollow-routes.js + app-routes.js + pages/{nav,shell,settings}.js
├── example/                  example 程序
│   ├── app.json
│   └── web/                  六张样例页 + 自己的 assets/app-routes.js、hollow-samples.js、pages/
├── scripts/                  check.js / test.js / pixcheck.js / pack.ps1 / make-icon.js
├── docs/                     规格、调研与升级方案
├── .profile/ example/.profile/   运行期数据与窗口位置（按程序分目录，已 gitignore）
└── logs/ example/logs/           进程输出落盘（已 gitignore）
```

页面清单只有一份声明：各程序的 `assets/app-routes.js`（唯一实现是共享的
[`web/assets/hollow-routes.js`](web/assets/hollow-routes.js)）。宿主开屏页、顶栏导航与设置齿轮、
程序记忆、`pixcheck` 默认采样页都从它读——加一页只改路由表一行 + 放一个 HTML。

## 页面

| 程序 | 页 | 地址 | 演示什么 / 规范看哪 |
| --- | --- | --- | --- |
| shell | 面板 | `/` | 空面板 | [docs/01](docs/01-architecture.md) [docs/05](docs/05-extend.md) |
| shell | 控件 | `/controls` | 空按钮与空控件 | [docs/02](docs/02-design-system.md) |
| shell | 空白 | `/blank` | 全空页面 | [docs/05](docs/05-extend.md) |
| shell | 设置 | `/settings` | 外观、配色、背景动效开关、宿主与记忆 | docs/01 §4~§6 |
| example | 总览 | `/` | 这套壳子有几层、宿主此刻是什么状态 | [docs/01](docs/01-architecture.md) |
| example | 控件 | `/gallery` | 按钮 9 种角色 × 6 种状态、芯片、分段、页签、开关、输入、滑条、列表、抽屉、浮层菜单、提示层、文字档、图标 | [docs/02](docs/02-design-system.md) |
| example | 动效 | `/motion` | 四档时长、四条曲线、弹簧实测、加载四种说法、入场编排、跨页转场、极光件 | [docs/04](docs/04-motion.md) |
| example | 配色 | `/themes` | 11 套配色 × 明暗两档的色卡，切完用下面那排真控件验货 | [docs/03](docs/03-color-schemes.md) |
| example | 空白 | `/blank` | 新页起点：head 顺序、顶栏、滚动容器、卡片骨架 + 一排没接线的空控件 | [docs/05 §1](docs/05-extend.md) |
| example | 设置 | `/settings` | 外观三档、配色色卡、背景动效开关（现场生效并落盘）、宿主读数、程序记忆 | docs/01 §4~§6 |

界面只放示例，规范放文档。文字对比度不靠声明值，`npm run pixcheck` 截真实像素、按 WCAG 相对亮度算。

## 装依赖跑不起来？打包

```powershell
npm run pack                  # shell 绿色版：源码 + Electron 运行时，解压即双击（不含 example/）
npm run pack:src              # shell 源码包（对方自己 npm install）
npm run pack:example          # example 绿色版
npm run pack:example:src      # example 源码包
```

产物在 `dist/hollow-shell-<版本>-<时间戳>.zip` / `hollow-example-…zip`，解压后双击
`启动.bat` / `启动-overlay.bat` / `启动-纯净.bat` 即可（脚本由 `pack.ps1` 生成，内容全 ASCII，
显式带 `--app=shell|example`，见 [docs/05-extend.md §6](docs/05-extend.md)）。

## 文档索引

1. [01-architecture.md](docs/01-architecture.md) — 两程序结构、启动时序、两档外壳、IPC 契约、安全边界、静态服务器、配置与偏好
2. [02-design-system.md](docs/02-design-system.md) — token → 基座 → 组件 → 页面的分层，每种组件的规格与约束
3. [03-color-schemes.md](docs/03-color-schemes.md) — 11 套配色的分工模型、明暗档、对比度地板、新增流程
4. [04-motion.md](docs/04-motion.md) — 时长档、曲线、弹簧、跨页转场、极光层（静态皮肤/动效拆分）、无障碍出口
5. [05-extend.md](docs/05-extend.md) — 加页面 / 加控件 / 接后端 / 换图标 / 打包 / 常见坑
6. [06-open-source-shell-research.md](docs/06-open-source-shell-research.md) — 成熟开源外壳样本逐仓核对：抄什么、不抄什么
7. [07-upgrade-plan.md](docs/07-upgrade-plan.md) — 本次双程序升级的范围、验收口径与实施顺序

## 授权与第三方

见 [LICENSE.md](LICENSE.md)。要点：本项目代码可自由使用；内嵌字体（Inter、思源黑体）为
SIL OFL 1.1，图标（Lucide）为 ISC。字体与图标的授权文件随包附带，**不要删**。
