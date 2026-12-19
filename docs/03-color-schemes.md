# 03 · 配色方案（11 套 × 明暗两档）

> 这一卷讲**颜色怎么分工、一套方案要写哪些角色、对比度怎么验收**。
> 组件本身长什么样在 [02-design-system.md](02-design-system.md)，光与动在
> [04-motion.md](04-motion.md)，加一套方案的操作步骤在 §7 与 [05-extend.md](05-extend.md)。
> 现场样例与可点击的实测数字在 `/themes` 页。

## 1. 四层分工，谁改什么

| 层 | 文件 | 写什么 | 不写什么 |
| --- | --- | --- | --- |
| 裸值 | [web/assets/apple-tokens.css](../web/assets/apple-tokens.css) | Apple 官方/社区报告的原始值 + 溯源标签 | 任何「这个角色在我的程序里是什么色」的判断 |
| 角色 | [web/assets/pw-base.css](../web/assets/pw-base.css) | `--pw-*` 角色（画布、面、墨、线、填充、语义、控件尺寸、时长） | 具体十六进制（原生档只引用 token） |
| 方案包 | [web/assets/themes/](../web/assets/themes/) | `html.hollow-theme-<id>[data-apple-mode=…]` 里**重映射同一批 `--pw-*` 角色** | 新组件、新选择器、新造色 |
| 补丁 | [chrome/art/27-contrast.css](../chrome/art/27-contrast.css) | 逐方案、逐明暗，在信息面作用域内压低/提亮若干角色 | 画布与顶栏（那是 20-surface 的活） |

**值只能往上走**：方案包可以覆盖 `--pw-*`，但每个值必须能指回官方色板或本仓库已有的
alpha。溯源标签写在各文件行尾：

- `[OFFICIAL]` = 该品牌/主题官方仓库、官网原文抄录的值。Apple 官方没公布尺寸的地方
  **不允许**标这个；
- `[COMMUNITY]` = 社区逆向/报告值（Apple 未公布，但多方一致）。可以用作默认值，
  但来源必须写到具体是哪一个仓库、哪一份逆向文档；
- `[WEB]` = 本仓库的自定义近似（例如主题的 `--pw-accent-contrast` 没有官方变体，就直接随 accent）。
  量出来的值必须**带上量的方法**，如「#cba6f7 上白字仅 2.0:1 → 用官方 crust 深字 9.3:1」
  （[theme-catppuccin.css:93](../web/assets/themes/theme-catppuccin.css#L93)）；
- `[MARKETING]` = 只出现在宣传材料里的档位（如 17px 间距档）。

为什么这么较真：这套模板将来会被反复抄。抄的人看不到出处，就会把社区值当官方值传播，
或者在下次改配色时把量过的对比度当成随手写的数字改掉。

`apple-tokens.css:NNN` 这种写法是**指向本仓库那份 token 文件的具体行**，
改 token 文件时记得同步这些行号（`npm run check` 不查这个，靠人）。

## 2. 角色清单（这就是「色的分工」）

一套方案要写满的就是这张表。漏一项不会报错，只会**那一处静默继承原生值**——
俗称「半套皮肤」。

| 组 | 角色 | 用途 | 原生档取值 |
| --- | --- | --- | --- |
| 表面梯 | `--pw-canvas` | 页面底 | `#F2F2F7` / `#1C1C1E`（**不是纯白纯黑**） |
| | `--pw-panel` | 卡面、面板 | `#FFFFFF` / `#2C2C2E` |
| | `--pw-row` | 行、输入底 | 梯子再下一格 |
| | `--pw-btn` / `--pw-btn-hover` | 控件实色脸 + 悬停一格 | 原生是 ink 的 alpha 阶梯，主题用官方 surface |
| | `--pw-menu` | 菜单/浮层底 | 同 panel，浮层在暗档再上一格 |
| | `--pw-line` | 分隔线（hairline） | separator 官方 alpha：浅 29%、深 60% |
| | `--pw-thumb` | 滑条/开关的拇指面 | 白钮（浅档）/ 官方 panel |
| 墨梯 | `--pw-ink` → `--pw-ink-4` | 正文 → 占位 | label / secondaryLabel / tertiaryLabel / quaternaryLabel |
| 填充梯 | `--pw-fill` → `--pw-fill-4` | 弱背景、hover 面 | 官方 fill alpha .20/.16/.12/.08（深档 .36/.32/.24/.18），底色换 ink |
| 语义 | `--pw-accent` / `--pw-on-accent` / `--pw-on-hue` | 主操作、当前值；实心上写字的那个色（金/橙/绿/红这类**非 accent** 的实心块走 `--pw-on-hue`：白天近白、黑夜近黑） | systemBlue / 白 |
| | `--pw-accent-contrast` | 高对比档的强调色 | 主题无官方变体时随 accent `[WEB]` |
| | `--pw-success` `--pw-gold` `--pw-danger` | 成/警/败 | systemGreen / systemYellow / systemRed |
| 功能字 | `--pw-tx` `-strong` `-2` `-3` `-accent` `-success` `-warning` `-danger` `-code` `-label` | 「这段字是干什么的」而不是「这段字多深」 | 见 [themes.css](../web/assets/themes/themes.css) §1 的原生默认档 |

`--pw-tx-*` 是**语义入口**：正文用 `tx`、链接用 `tx-accent`、代码用 `tx-code`。
组件里只允许读这一层，所以换方案时不需要动任何组件 CSS。
强调优先靠字重（`--pw-tx-strong = --pw-ink`），不靠换色——历史批次立的规矩。

**读的颜色 ≠ 按的颜色**：同一套里有两族语义色，混用是配色最容易犯的错。
`--pw-tx / tx-2 / tx-3` 永远压在 panel/canvas 上读，不参与「能不能点」；
`--pw-tx-accent / success / warning / danger / code / label` 各方案给的是**为该底色调过
对比度**的一支，所以亮档偏深、暗档偏亮。而 `--pw-accent / success / gold / danger` 是
可点表面的颜色——同一句里的「成功」用 `--pw-tx-success`，一颗能点的「成功」按钮走
good 档（混的是 `--pw-success`）。实心块上的字只认 `--pw-on-accent`，各方案的
on-accent 都按明暗档分别量过，pastel 方案（catppuccin 暗档紫）上白字只有 2.0:1。

淡面档（`.pbtn.gold/.good/.warn/.bad/.violet/.info` 与 `.chip.*`）不引入任何新 hex：
**面** = 语义色 `--pb-hue` 洗 12% 进当前按钮脸（悬停 16~18%；`.chip` 洗 20% 进
`--pw-fill-3`），**字** = 同方案「当字那一支」`--pb-tx` 混 30% 进 `--pw-ink`，
`.borderless` 是 80%（[pw-components.css:168](../web/assets/pw-components.css#L168)、
[190](../web/assets/pw-components.css#L190)）。混的都是变量，所以换方案时这些档位自动跟。
字要混进墨而不是用纯色：warn 档的橙在浅档对比度天然偏低，整支纯色反而过不了地板。

按钮角色档承担的语义（色相映射表在 [02 §5](02-design-system.md)，这里是**为什么选这支色**）：

- `gold`（`--pw-gold`）：「有价值但不是错误」——收藏、评分、稀有度；开关态整块变金。
- `good`（`--pw-success`）：成功语义的可点版本；提示文字用 `tx-success`，别拿按钮冒充。
- `warn`（脸用 `--pw-tx-warning`）：提醒但放行，比 danger 轻一档。
- `violet`（`--pw-tx-code`）：中性偏「技术」的分类色，用来区分动作类别，不承担好/坏语义。
- `info`（`--pw-accent` 淡面版）：想要 accent 的存在、但不想要 primary 的「必须点」压力。

光影材质（`--sk-gloss / rise / rise-hi / sink / sink-soft`、`--pw-ring-hairline`，定义在
[pw-base.css](../web/assets/pw-base.css)）与颜色**正交**：换配色不换质感，一个控件只用一种材质。

表面梯子的深度只到**两级半**：页面底 → 卡面 → 浅槽（`--pw-fill-3`，不再另造一种灰）。
层级靠**背景亮度**表达，不靠又重又脏的大投影——深色模式加阴影是错的（DM:707）。

浮层不是第三种模式：`.elev` 在暗档把表面梯**整体上移一格**（`#2C2C2E → #3A3A3C`），
浅档到白就到顶，改用 1px 分隔边。这是 HIG 的「让浮在上面的东西本身更亮」，不是加阴影。

## 3. 11 套清单与官方值

方案清单只有一处真源：[hollow-routes.js](../web/assets/hollow-routes.js) 的 `SCHEMES` 数组
（`hollow-boot.js` 的 `SCHEMES` 与 `pixcheck.js` 默认方案都从它读）；色卡用的 hex 在
[hollow-boot.js](../web/assets/hollow-boot.js) 的 `SCHEME_UI`（挂成 `PW.schemeCards`；CSS 变量只能解析
「当前生效的那一套」，11 张色卡必须各自写死）。
下表的 canvas/panel/ink/accent 就是 `SCHEME_UI` 里的值，明档 / 暗档：

| id | 中文 | 溯源（各文件头有全量） | 浅：canvas · panel · ink · accent | 深：canvas · panel · ink · accent |
| --- | --- | --- | --- | --- |
| `native` | 原生 | Apple HIG 系统色（apple-tokens.css） | F2F2F7 · FFFFFF · 000000 · 007AFF | 1C1C1E · 2C2C2E · FFFFFF · 0A84FF |
| `everforest` | 森林 | sainnhe/everforest `palette.md`（medium 变体） | EFEBD4 · FDF6E3 · 5C6A72 · 3A94C5 | 232A2E · 2D353B · D3C6AA · 7FBBB3 |
| `rosepine` | 玫瑰木 | rosepinetheme.com `palette.json`（Dawn/Moon） | faf4ed · fffaf3 · 464261 · 286983 | 232136 · 2a273f · e0def4 · 3e8fb0 |
| `gruvbox` | 炉火 | morhetz/gruvbox `colors/gruvbox.vim` | ebdbb2 · fbf1c7 · 3c3836 · af3a03 | 1d2021 · 282828 · ebdbb2 · fe8019 |
| `ayu` | 琥珀 | ayu-theme/ayu-vim `colors/ayu.vim` s:palette | FAFAFA · FFFFFF · 5C6773 · FF6A00 | 212733 · 272D38 · D9D7CE · FFCC66 |
| `kanagawa` | 浪墨 | rebelot/kanagawa.nvim `lua/kanagawa/colors.lua` | dcd5ac · f2ecbc · 545464 · 4d699b | 181820 · 1F1F28 · DCD7BA · 7E9CD8 |
| `claude` | claude | anthropics/skills 品牌七色 + claude.com 提取值 | faf9f5 · efe9de · 141413 · d97757 | 181715 · 252320 · faf9f5 · d97757 |
| `catppuccin` | 暮紫 | catppuccin/palette 官网 Palette 页 | e6e9ef · eff1f5 · 4c4f69 · 1e66f5 | 181825 · 1e1e2e · cdd6f4 · cba6f7 |
| `nord` | 极夜 | nordtheme.com Docs ▸ Colors and Palettes | eceff4 · e5e9f0 · 2e3440 · 5e81ac | 2e3440 · 3b4252 · eceff4 · 88c0d0 |
| `solarized` | 青金 | altercation/solarized README「The Values」 | eee8d5 · fdf6e3 · 586e75 · 6c71c4 | 002b36 · 073642 · 839496 · 268bd2 |
| `bamboo` | bamboo | ribru17/bamboo.nvim `lua/bamboo/palette.lua`（vulgaris） | fafae0 · eaead0 · 3a4238 · 27850b | 252623 · 2f312c · f1e9d2 · 8fb573 |

`native` 不是主题文件，而是「`html` 不挂任何 `hollow-theme-*` 类」这个状态——
所以 27-contrast 里原生段用的选择器是 `:not([class*="hollow-theme-"])`。

有几处「看起来像 bug 的一致」是原方案的设定，照抄比「修正」更诚实，但必须在文件头注明，
否则下一个人会顺手改掉：rosepine 的 success 与 accent 是同一支 pine（官方就没给 green，
blue 同时兼任 info 与 ok，[theme-rosepine.css:46](../web/assets/themes/theme-rosepine.css#L46)）；
claude 的 accent 在明暗两档同为 #d97757（[theme-claude.css:67](../web/assets/themes/theme-claude.css#L67)、
[106](../web/assets/themes/theme-claude.css#L106)）。

## 4. 明暗怎么定

- 三档外观：`auto` / `light` / `dark`，存 `localStorage['hollow.appearance']`。
  `auto` 由 `matchMedia('(prefers-color-scheme: dark)')` 现算。
- 配色方案：权威值存各程序目录的 `.profile/ui.json`（`scheme` 字段）。preload 在文档创建时经
  `HollowHost.scheme` 注入首屏，`hollow-boot.js` 的 `bootScheme()` 以它覆盖 localStorage；页面里
  `PW.setScheme()` 同时写 localStorage 并 IPC `setScheme` 落盘。这样静态服务端口顺延换 origin 后
  配色也不会「自己变回去」。老会话里已有的 localStorage 值会在第一次启动时回灌到 `ui.json`。
- 落地的只有一个属性：`html[data-apple-mode="light|dark"]`（[hollow-boot.js:119](../web/assets/hollow-boot.js#L119)）。
  所有方案包都以它为第二维，因此**方案 × 明暗 = 22 张皮，代码只有一份**。
- 无障碍：`prefers-contrast: more` 时加 `html[data-apple-contrast="more"]`，
  原生档切到 Apple 的 high-contrast 系统色（`--apple-contrast-*`，
  [apple-tokens.css:103 附近](../web/assets/apple-tokens.css#L103)）；
  `prefers-reduced-transparency: reduce` 时 `PW.reduceTransparency` 为真，
  极光层与毛玻璃退成实面。两个开关在设置页都能手动扳，不只等系统。

## 5. 对比度地板与探针

地板就是 WCAG：**小字 4.5:1，大字 3.0:1**（≥24px，或 ≥18.66px 粗体）。
判定分三级（[example/web/assets/hollow-samples.js](../example/web/assets/hollow-samples.js) 的 `HB.verdict`）：
达标 `ok`；差 1 以内 `warn`；再差 `bad`。

关键是**数字必须当场量**，不能抄表：

```js
HB.contrast(fg, bg)          // 相对亮度 L=(0.2126R+0.7152G+0.0722B)，先按 WCAG 的 gamma 线性化
HB.verdict(v, big)           // ok / warn / bad
HB.resolved('--pw-ink-2')            // 探针挂在 body 上量
HB.resolved('--pw-tx-success', card) // 探针挂在卡里量 ← 验收要用这一种
```

`resolved()` 的做法是造一个 `aria-hidden` 探针元素，把 `background: var(--pw-ink-2)`
交给自己，再读 `getComputedStyle` 回来的 **rgb**。为什么绕这一圈：`color-mix()`、
现代色彩函数在 computed style 里可能返回非 rgb 字符串，直接读声明值等于什么都没测。
半透明（`rgba` 的次要字）先按给定底色压成实色再算——面板是 93% 不透明的，
压完才是眼睛真正看到的对比。

第二个参数不是可有可无的修饰，是**这条数字有没有意义**的分界：

- 自定义属性在**声明处**替换完就定死了。补丁把 `--pw-success` 重定义在 `.card` 里，
  探针挂在 `body` 上量到的就是没打补丁的裸值——22 档全绿会变成 75 档假红。
- token 在这个作用域里**没定义**时，`var()` 让声明整体作废，探针拿到 transparent，
  而透明色算出来正好是 `1.00:1`：看着像灾难，其实是根本没测到。所以 `resolved()`
  先问一句 `getPropertyValue` 有没有值，没有就返回 `null`，这一行在表里显示 `n/a`。
- 「正文压在画布上」这一类不在卡里，所以量它时探针要单独挂到画布作用域，
  别拿卡里的字色去比画布底色。

界面上不再摆这张表（页面只留能点的示例），但量法没变：`HB.contrast` / `HB.verdict` /
`HB.resolved` 三个探针函数仍在 `example/web/assets/hollow-samples.js` 里导出，随时能在控制台现场量。
**改配色之后的验收 = 跑 `npm run pixcheck`（门4）**：它截真实像素、按最差面簇卡地板，越线 exit 1。
本仓库当前口径：11 套 × 明暗 = 22 档，最差档过线（最低的是三级字，走 3.0 的大字地板）。

## 6. 27-contrast 为什么只写 token

同一套语义色压在 11 个方案上，对比度会散成一片。实测里最容易塌的三类：

- 语义字（金/红/绿）压在浅色面板上：白天档普遍 1.3~3.2；
- 信息面里的次要字、三级字：多处低于 4.5；
- 白天档「卡面 vs 画布」比值 1.03~1.06，卡浮不起来。

做法十条，都是这套模板愿意长期遵守的：

1. **一个方案一段、明暗分开**，色值按该方案自己的色板手调后写死。
   不用一条通用公式套 11 套——公式在暖纸上算出来的数「看着对、看着不像」。
2. **值写进 token，不写死在类上**：

```css
html.hollow-theme-everforest[data-apple-mode="light"] body .pw-btip,
html.hollow-theme-everforest[data-apple-mode="light"] body :is(.card, .well) {
  --pw-gold: #8a5c00;    /* 5.4:1（原 #DFA000 2.07） */
  --pw-danger: #b33633;  /* 5.6:1（原 #F85552） */
  --pw-ink-2: #5f6c5b;   /* 次要字 5.1:1（原 #939F91 2.47） */
  --pw-tx-danger: #c3413f; /* 功能字·破坏 3.04→4.70:1（原 #F85552，压深 42%） */
}
```

3. **文字层要单独打，别指望上游补丁传下来**。`--pw-tx-success` 这类功能字在主题包里写的是
   `var(--pw-success)`，而自定义属性在**声明处**替换完就定死了：只在 `.card` 里改
   `--pw-success`，卡里的 `--pw-tx-success` 还是 `html` 上算好的原值。这条是实测翻出来的坑——
   补完基础 token 后表里仍然一片红，量到的是「面板里 success 已经 `#5e6e00`、
   tx-success 仍是 `#8da101`」。所以每个文字角色都得逐条重定义。
4. **实心块上的字（`--pw-on-accent`）先挪底色，再考虑翻字色**。accent 常常是中调，
   白字和方案深字两头都不到 4.5；压深/提亮底色只动明度（肉眼只是这颗更沉），
   把亮字翻成深字则是整颗按钮换物种。所以规则是：推移 ≤18% 就动底色，
   超过 18% 且该方案深字本来就达标才翻字色（claude 白天档 38% → 翻深字 `#141413`）。
   solarized 黑夜是这一条走了两遍的例子：token 按面板验收过 4.63，但渐变在 token 之上又把脸压暗
   （token `#4a94d5`、实测最差簇 `#4284be` = 3.76，约 0.78× 亮度），字挪到顶仍差 0.8；
   于是按口径再抬底色一档到 `#63a2dc`（累计提亮 17%，仍在 ≤18% 内），像素实测 4.60。
5. **探针量的是 token，不是像素**。实心按钮的脸是 `background-image` 渐变叠出来的
   （顶亮 + 底暗），渐变在 token 之上又改了一次明度——本仓库就栽过这一条：
   22 档探针全绿，而 `/motion` 那颗 `.primary` 顶部实测只有 3.2:1（混了 28% 白）。
   所以改完 accent 之后，除了 `/themes` 那张表，还要跑一次**截屏聚类**：
   取占比 ≥8% 且与字色不同族的面簇，按最差那一簇算比值。
   口径写进 [02 §5 第 4 条](02-design-system.md)：实心档只许往下压，顶亮只给 1px 内描边。
   跑这套截屏还有两条纪律，都是踩过才写下来的：**同一个 CDP 端口只能有一个采样器**
   （两条扫描并发会互相 `setScheme`，产出「native 黑夜读出 everforest 墨色」这种自洽的假数据，
   交集一算就发现两次没有一条重合同），以及**采样前先注入 `transition/animation: none`**
   （入场 stagger 还没淡进来的按钮会被拍成纯面板色，面簇出现 `@100%` 就是它）。
   这三条纪律已经固化成仓库里的**门4**：[scripts/pixcheck.js](../scripts/pixcheck.js)
   （`npm run start:debug` + `npm run pixcheck`，越线即 exit 1，用法见 [05 §7](05-extend.md)）。
6. **控件字怎么挪都够不着时，才动结构 token**（`--pw-ink` / `--pw-btn` / `--pw-btn-hover`），
   而且只在卡面段里动。触发条件是「六支角色的脸各用一支饱和色洗 12%、字又混 30% 进同一支墨，
   单挪 ink 或单挪 btn 都拉不齐」——此时做二维联挪（ink 往亮/暗、btn 往反方向，取位移之和最小）。
   solarized 黑夜就是这一条逼出来的：官方把按钮脸放在 base01（它的强调正文位），中性字脸 1.81，
   联挪之后 6.02，六支角色随之全部过线，不需要再动任何 tx。
7. **悬停面单独验收**：`--pw-btn-hover` 是「同梯上一格」，比常态更贴 accent，中性字常从 4.8 掉到 3.9。
   补它的取值原则是**往常态底回插、取仍然过线（4.3）的最大幅度**，保住方案自己那一格的方向与手感，
   而不是压成和常态同色；够不到的写进注释当已知边界，见 [02 §5 第 8 条](02-design-system.md)。
8. **选中态是第三种脸，且它比 token 数学更暗**。`.chip.on` / `.pchip.on` 的脸在
   [20-surface.css:364](../chrome/art/20-surface.css#L364) 是
   `color-mix(--pb-hue 22%, --pw-panel)` + 同色 16% 顶膜 + inset 高光，`.pseg .pill` 同构但走
   `--pw-accent 20%`（[20-surface.css:335](../chrome/art/20-surface.css#L335)），字都是纯 `--pw-ink`。
   两个坑叠在一起：拿 18% 当尺会把脸算浅（实测差 0.6 个比值点，模型 4.71 / 像素 4.07），
   而 `--pw-panel` 是**半透明**的，真正垫在下面的是极光画布——按灰 128 合成永远算不准。
   所以选中态只能按第 5 条的截屏聚类验收，token 表在那一格不作数。
9. **改 token 之前先确认组件读的是哪一支身份**。同一个色相有两个身份：`--pb-hue` 当脸、
   `--pb-tx` 当字（[pw-components.css:84](../web/assets/pw-components.css#L84)）。上一版按钮的字
   混的是 `--pb-hue`，于是这一段压深过的 `--pw-tx-*` **一行都没落到按钮上**：注释里写着 4.85，
   像素读出来仍是方案原色——catppuccin 白天「详情」4.23、ayu 白天 4.07、everforest 白天 4.48。
   把按钮与角色片的字改成混 `--pb-tx` 之后，这些格子全部自己过线，**一行组件层改动抵掉四段皮肤层补丁**。
   于是验收多一步：tx 补丁落地后要用截屏读回按钮字色、按 `label = M·tx + (1−M)·ink` 反解一次，
   解出来的原色不等于 tx token 就是没接上（按钮/角色片 M=.3，`.borderless` M=.8）。
10. **截屏验收只量字身所在的那一段**。矩形 clip 会带进两类不是「字底」的像素：药丸两端半圆
    之外的 panel（solarized 黑夜「需复核」实测差 computed bg **448**），和只铺在顶上 1/4 的渐变高光
    （逐行地图：高光 `#484858` 在第 1 行、字在第 4~5 行）。两者都会造出 1.18~1.46 的**假越线**。
    口径：左右各让出一个圆角半径，竖向只取 32%~85%；再把面簇限定在「离 computed bg ≤90」的同族里
    ——真正该收的下半截压暗（`#4284be` vs token `#4a94d5` 差 47）留在窗口内，面板渗色被切开。
    绿色版自检就是这么从 7 条假越线收敛到 0 条，同时 claude 黑夜实心 4.68、solarized 黑夜主操作
    4.63 仍然报得出来：收紧窗口不以漏检为代价。这套窗口就是 `scripts/pixcheck.js` 的默认口径。

作用域限定在信息面（`.card` / `.well` / `.pw-btip`）之内，画布和顶栏不受牵连；
而 `.chip.gold`、`.pbtn.bad`、`.pw-btip b` 这些**读 token 的组件自动跟着修好**——
前提是它们读的就是被改的那一支身份，这条由第 9 条负责验。
历史批次的坑：早先写死在类上，每加一个语义件这里就要补一行，漏一个就是
「别的都对，就它是灰的」。

唯一的例外是文件末尾第 12 段：正文直接落在页面底上（画布上下文）时不在信息面里，
`--pw-ink` 只能声明到 `body`。22 档实测里只有 solarized 需要——官方正文就是 base01/base1，
压在自己的 base2/base02 上 4.39 与 4.11，挪 6~7% 明度换表从黄变绿，肉眼看不出来。

改动纪律：改完必须复测（探针量渲染后像素，别只看声明值），并且**只在
`body` 作用域内**写规则——这条补丁属于注入层，页面在没有注入层的浏览器里
也要能看，所以它只调深浅，从不删角色。

## 7. 新增一套：六步，缺一不可

配色页只留色卡和切完能验货的真控件，这张表是唯一口径。

| # | 动哪里 | 写什么 | 漏了会怎样 |
| --- | --- | --- | --- |
| 1 | `web/assets/themes/theme-<id>.css` | `html.hollow-theme-<id>[data-apple-mode="light"]` 与 `"dark"` 两块，至少写满 §2 的角色 | 角色缺失 → 该处继承原生值，出现半套皮肤 |
| 2 | [themes.css](../web/assets/themes/themes.css) 的 `@import` 列表 | 加一行 import（顺序无关，保持在末尾） | 整套 CSS 根本不进页面，点了没反应 |
| 3 | [hollow-routes.js](../web/assets/hollow-routes.js) `SCHEMES` | 把 id 加进数组 | `PW.setScheme` 判非法值回落 native，preload 白名单也认不出这个 id |
| 4 | [hollow-boot.js](../web/assets/hollow-boot.js) `SCHEME_UI`（`PW.schemeCards`） | 中文名 + 明暗两套官方 hex | 色卡网格少一颗，或预览空白 |
| 5 | [chrome/art/10-tokens.css](../chrome/art/10-tokens.css) 性格块 | 该方案的 `--art-pattern` / `--art-ember-shape`，并把它加进「原生档」那串 `:not()` 排除列表 | 新方案沿用默认微尘，且**原生档的反向选择器会把它的氛围覆盖掉**——最隐蔽的坑 |
| 6 | 验收 | 明暗各跑一遍 `/gallery`、`/motion`、`/themes`，对比度表全绿；`npm run pixcheck` 过线；`--mode=overlay` 开窗再看标题栏取色跟着变 | pastel 方案的 `--pw-on-accent` 错档 → 实心按钮上白字看不见（真踩过） |

第 5 步那条 `:not()` 列表值得单独记：原生档的性格是这样写的——

```css
html:not(.hollow-theme-everforest):not(.hollow-theme-rosepine):not(/* …10 个… */) {
  --art-ember-shape: mote;
}
```

它靠「排除所有已知主题」来命中原生档。新增方案不补进列表，就会既被自己的块上色、
又被这条反向规则改名，最终显示成原生档。

氛围层的色相**不需要新造**：`--art-a1..a4` 默认就接该方案的 `--pw-accent / gold / success / danger`
（[10-tokens.css:29](../chrome/art/10-tokens.css#L29)），底纹与极光用 `color-mix` 从这四支派生。
方案包把 §2 的角色写满，氛围就自动跟方案走；性格块只管图案、星尘形态（和必要的极光站位），
不动任何语义色。

## 8. 铁律（三条就够）

1. **不新造颜色。** 新组件需要颜色时，先问「这是哪个角色」，再读 `--pw-*`；
   要新角色就同时补满 11 套 × 2 档，否则不要加。
2. **中性色由方案包给，艺术层不新造中性色。** `20-surface` 的所有边、高光、阴影
   都由 `color-mix(--pw-ink/--pw-panel …)` 派生，只有「光与影的参数」（alpha、
   模糊、时长）是它自己的技法常量。
3. **改完就跑 `npm run check` 与 `npm run test`。** 静态门会报「用了但没定义的 token」，
   门5 会确认路由表里的方案/页面列表与页面实际加载仍一致——
   少写一个定义不会报错，只会让那一格静默回落到 `initial`。
