# 04 · 动效：四档时长、四条曲线、一台弹簧、一套跨页转场

> 现场版在 `/motion`：每个数字都能当场重播。规范正文只在本卷——页面只留示例本身。
> 这一卷讲**为什么是这几档**、**谁在驱动**、**怎么关掉**。
> 组件级的状态动效在 [02-design-system.md](02-design-system.md)，极光层的构成在
> [03-color-schemes.md](03-color-schemes.md) §7。

## 0. 一句话总则

三条总纪律：

1. 只动 `transform` / `opacity` / `background-position`；**不用 `transition: all`**，
   一条状态只列它真正变化的属性（动 width/height/top 会重排，60fps 立刻掉成 20fps）。
2. 同一状态只有一档时长——别在一个按钮上同时写 `.18s` 和 `.35s`。
3. **位移用弹簧、状态用淡变、按下必须瞬时**：凡是能被用户打断的运动用弹簧，不写死 duration；
   颜色/选中态淡进来而不是跳一下；按下反馈超过跟手档就会被读成「它在延迟」。

任何依赖环境的效果必须有用户出口（设置页「背景动效」开关 + 系统 `prefers-reduced-motion`）；
静态皮肤（`10/20/27`：token、面、对比度地板）不随这个开关消失，关掉的只是 `30-motion + art.js`。

唯一的例外写在 [30-motion.css:1-9](../chrome/art/30-motion.css#L1) 的注释里：
进度条那一格柔光是小面积合成层，允许动 `background-position` 之外的东西。

## 1. 时长档

### 组件层（`--pw-dur-*`，[pw-base.css:235-242](../web/assets/pw-base.css#L235)）

时长不是「随手写的毫秒数」，是**语义**：越短越接近「跟手」，越长越接近「移动一整块内容」。

| token | 值 | 语义 | 用在 |
| --- | --- | --- | --- |
| `--pw-dur-sk` | 0.18s | **跟手档**：超过它就会被读成「它在延迟」 | hover 抬升、按下下沉、小面积阴影 |
| `--pw-dur-fast` | 0.25s | **状态色档**：淡进来而不是跳一下（键盘感知窗口，[COMMUNITY]） | 选中态、开关轨道色、字色、换主题淡变 |
| `--pw-dur` | 0.35s | **位移与展开档**（`--apple-duration-default`） | 药丸滑动、抽屉、面板开合 |
| `--pw-dur-sheet` | 0.45s | 只给 sheet / 全屏级 | 底部弹层；给小按钮用这档 = 用户以为卡了 |

换主题淡变的落地方式：`hollow-boot.js` 只在真的切了档的那 ~320ms 给 `<html>` 挂
`.theme-anim`（[hollow-boot.js:102-104](../web/assets/hollow-boot.js#L102)），窗内过渡是
`--pw-dur-fast` 的 linear 淡变（[pw-base.css:332-337](../web/assets/pw-base.css#L332)）——
**它吃的是 `--pw-dur-fast` 档，不是 `--pw-dur` 档**。

### 艺术层（`--art-t-1..4` = 110 / 180 / 280 / 480ms）

氛围层自有一套更短的档（[10-tokens.css:23-26](../chrome/art/10-tokens.css#L23)），
因为它动的是氛围，不该抢内容的节奏。漂移类动画是另一码事：极光帘、光晕的周期在
20~80s 量级（`artHalo 26s`、`artDrift*`），慢到「只在余光里活着」才算对。

## 2. 曲线

| token | 值 | 干什么 |
| --- | --- | --- |
| `--pw-ease-out` / `--art-e-1` | `cubic-bezier(.22,1,.36,1)` | 出场、展开、页面入场——**拿不准就选它**（≈easeOutQuint，[WEB] 近似 Apple 观感） |
| `--art-e-2` | `cubic-bezier(.4,0,.2,1)` | 通用（Material 标准曲线）：跟 `--art-e-1` **二选一用到底**，别在同一个组件里换 |
| `--art-e-spring` | `cubic-bezier(.34,1.56,.64,1)`（末段过冲 1.56） | 回弹——只给「这个开关被扳过去了」这类动作（箭头转向、勾选弹出、药丸吸附）；**过冲只给小面积、短行程**的东西 |
| `--art-e-in` | `cubic-bezier(.55,0,1,.45)` | **离场专用**（菜单收起、浮层退出）：消失要「别挡路」，必须配更短一档的时长 |

纪律：**进场慢出、离场快进且更短**（菜单开 260ms / 关 220ms，右键菜单进 200ms / 出 160ms）。
同一段动画中途换曲线，观感就变成「前后不是一回事」。

## 3. 弹簧引擎 `PW.spring`

Apple 的运动模型是 `spring(damping, response)`，不是 duration：`response` 是多快到位、
`bounce` 是弹多少（域 −1…1，[OFFICIAL]）。CSS 侧只能用 cubic-bezier 近似，真弹簧在 JS 里跑
（[hollow-boot.js:228-299](../web/assets/hollow-boot.js#L228)）。

```js
PW.SPRING.smooth /* response .5, bounce 0  */  // 临界阻尼，刚好不过冲 —— 内容切换、列表重排、淡入淡出，凡是「别抖」的地方都用它
PW.SPRING.snappy /* response .5, bounce .2 */  // 轻微弹跳：按钮、开关、分段药丸——要「干脆」但不想软塌塌
PW.SPRING.bouncy /* response .5, bounce .3 */  // 明显弹跳：只给拖拽吸附/可玩场景，用在常规导航上会显得幼稚

var sp = PW.spring({
  from: 0, to: 240, velocity: 0,        // 传当前速度 = 可续接
  response: 0.5, bounce: 0.2, epsilon: 0.4,
  onUpdate: function (x, v) { el.style.transform = 'translateX(' + x + 'px)'; },
  onEnd: function (x) { el.style.transition = ''; }
});
sp.redirect(newTarget);                 // 中途改向：拿最后一帧的 x/v 重开，不断层
sp.stop();
```

三处实现细节，都是踩出来的：

1. **`toPhysical(duration, bounce)` 是反解**，不是 Apple 公布的公式
   （[hollow-boot.js:232-241](../web/assets/hollow-boot.js#L232)）：
   用两个官方锚点双向校验（T=.5/b=.3 → k=157.9/c=17.6；k=100/c=10 → T=.6283/b=.500），
   误差量级 ≈0.014，止于官方值自身的舍入精度。
2. **墙钟兜底**：`response + 400ms`（下限 140ms）没跑完就直接写到位。因为 rAF 在后台标签页、
   被遮挡窗口里会**一帧都不回调**——上一版只靠 rAF，药丸位移停在起点，而「选中」全靠这颗药丸表达。
   口径：**动效不能是唯一信息通道，也不能砍掉反馈**。
3. **`dt` 上限 1/30**：标签页切回来那一大步不能当真实时间积分，否则弹簧会瞬移。

`Reduce Motion` 下不是「砍动画」而是「收紧弹簧」：`bounce → 0`、`response → min(response, 0.2)`
（[OFFICIAL] HIG 口径）。

### 现成接线

- `PW.layoutPills(animate)`：`.pseg` 药丸的唯一实现（分段控件、页签共用），弹簧参数
  `response .35 / bounce .2 / epsilon .4`（[hollow-boot.js:327-328](../web/assets/hollow-boot.js#L327)）。
  药丸位置**完全由 JS 量出来写 `transform`**——CSS 的 `:target` 或兄弟选择器做不到「滑过去」，
  而速度续接让连点也看不到回抽。
  ⚠ 里面那句 `let` 不是风格问题——每个分段各开一层作用域，闭包读的是变量当前值，
  `var` 会让弹簧把位移写到最后一个控件的药丸上。
- `PW.settleSwapIn(host, isCurrent)`：内容换页时的落位；同样带 600ms 兜底。
- `PW.HYSTERESIS = 10`：手势判定阈值（拖过 10px 才算拖拽，否则算点击）。
- `PW.TAP = 44` / `PW.TAP_MIN = 28`：热区地板与桌面紧凑档下限。

## 4. 跨页转场（View Transition）

页面侧只需要两行（[pw-components.css:841-846](../web/assets/pw-components.css#L841)）：

```css
@view-transition { navigation: auto; }
body > header { view-transition-name: appbar; min-height: 48px; }
```

于是普通 `<a>` / `location.href` 跳转也有交叉淡入，且**顶栏是同一块东西在移动**，
不是「旧页的栏淡出 + 新页的栏淡入」。⚠ 规范里祖先已命名时后代的 `view-transition-name`
不参与，所以 header 内部（含 `.branchnav`）不再单独命名。

主进程还需要开一次 feature：这代 Chromium 里 `ViewTransitionOnNavigation` 默认可能是关的，
两页都写了 `navigation: auto` 也一次都不触发 → `main.js` 拼 `enable-features`（读旧值再合并，
别覆盖）。关的时候不在主进程拦，而是 preload 从**文档侧**插
`@view-transition { navigation: none !important; }`（`#hollow-vt-off`）——旧文档说了算。

### 各区块依次落位

整页一张快照只能整体淡入，「各个部分依次出来」做不到。所以
[art.js:468-474](../chrome/art/art.js#L468) 在 `pagereveal`（拍新页快照**之前**）按文档顺序给
`main` 的顶层区块命名 `hsec1…hsec8`（最多 8 块），每块单独成像，CSS 再按名字错开：

| 阶段 | 时长 | 曲线 | 说明 |
| --- | --- | --- | --- |
| 旧页（`root`）上浮淡出 | 190ms | `ease-in` | 退场比进场短一档；位移只 6px（`artVtOut` 的 `translateY(-6px)`）——一大就变成「翻页」，不是「换内容」 |
| 新页底色（`root`）淡入垫场 | 200ms | `--art-e-1` | root 不再整页位移，位移交给各区块 |
| 每个区块 `artSecIn` | 320ms（从 14px 落回） | `--art-e-1` | 延迟：第 1 块 0ms｜第 2/4/6 块 60ms｜第 3/5/7 块 120ms｜第 8 块 180ms |
| 顶栏 `appbar` | 组 300ms / 交叉 160ms | — | 独立交接一次，不跟着内容跑 |
| 环境层 `artbg` | **不动** | — | `#art-bg` 单独命名且 `animation: none` |

延迟按「第几块」给而不是均匀递增（奇偶交错），是为了单列堆叠、两列/三列栅格**落在这同一套节拍上**；
区块由 JS 按文档顺序命名，新页什么都不用写就自动接上这个节奏。
口径是 HIG 的「Tab 切换 ≈ 近似瞬时」：只做淡入 + 4~6px 微位移，**不做左右滑、不做缩放**。
环境层必须单独拎出来：它本来是一整块固定合成层，留在 root 快照里会被强迫跟着内容重栅格
（实测带艺术层时新页 DCL 多 ~170ms），而且内容上浮 12px 时背景会跟着挪一条边。

### 顶栏药丸与导航的节奏（最容易做错的一段）

[art.js:364-429](../chrome/art/art.js#L364) 的 `navGo`：

1. 点击当帧先切 `.on` / `aria-current`——**选中态先给**，键盘和读屏立刻拿到结果，动画只是视觉层；
2. 同帧起弹簧把药丸滑向目标格（`response .2 / bounce .12`，180ms 时只剩 1~2px）；
3. **固定 180ms 后**发导航（用墙钟，不跟弹簧实际时长走），于是旧页快照拍到的就是滑完的样子，
   两张顶栏快照不重影；
4. 900ms 内连点忽略（判连点用 `navBusy &&` 守门，否则「加载后 0.9 秒内的第一次点击」被误吞）；
5. 键盘 Enter/Space 走同一条路径；`reduce` 时 `navGo` 返回 `false`，不拦默认行为。

### `html.vt-ok`

[30-motion.css:102-133](../chrome/art/30-motion.css#L102) 的入场兜底编排靠这个类让位，
它由 `art.js` 的 `syncVtFlag()` 现算：有 `document.startViewTransition`、外壳没关转场
（`HollowHost.vt !== false`）、文档里没有 `#hollow-vt-off`——三条都成立才打。
判错的后果是双向的：该打没打 → 入场动画被新页快照拍进去，整页「先灰一下再亮」；
不该打却打了 → 老浏览器彻底没有入场。

## 5. 浮层与控件的开合

| 对象 | 进 | 出 | 编排 |
| --- | --- | --- | --- |
| 「更多」下拉 `.more .mpop` | 150ms 淡 + 260ms `--art-e-1` 位移 | 140ms 淡 + 220ms `--art-e-in` | 面板先到、行再落位：行按 **18ms 一级**从顶边落位（`artMenuIn 240ms`），10 行封顶不再加——步进 >30ms 会读成「卡顿后陆续弹出来」，菜单太长则尾巴等不起 |
| 下拉列表 `.psel .psel-list` | 同上 | 同上 | 行步进 **14ms**（选项更密） |
| 箭头 `.pcv` | `transform 260ms --art-e-spring` 转 180° | 同 | 转向用弹簧：这是「扳过去」的动作，线性会像计时器 |
| 勾选 `.pck` / `.pmenu .chk` | `artCheckIn 280ms --art-e-spring` | — | 三种勾选位共用同一档曲线，别同一种状态两种弹法 |
| 右键菜单 `.menu` | `artMenuIn 200ms` | `artMenuOut 160ms` + `pointer-events:none` | 离场靠 `visibility` 延迟保证动画播完 |

⚠ `visibility 0s linear 220ms` 那一句不是多余：没有它，面板在离场动画播完前就被摘掉，
只看得见「啪」地消失。

面板背后的 `backdrop-filter` **不参与动画**——模糊每帧重算是这类浮层掉帧的真实原因。

单件入场 `.pop-in`：`--pw-dur` + `--art-e-spring`，scale .94→1 + 6px 上浮
（[hollow-pages.css:286-287](../web/assets/hollow-pages.css#L286)）。只给「刚出现的**一个**东西」
（新卡片、新提示、被搜索命中的第一条）；整页入场不用它——那是转场的活（§4）。

⚠ 页内动画**不要借用艺术层的 keyframe 名**（如 `artMenuIn`）：`--art=0` 时整层不注入，
借来的名字会静默失效，看起来像「动画坏了」。页面自己写 keyframe；token 用带回退的写法，
如 `var(--art-e-1, var(--pw-ease-out))`。

## 6. 按压与扫光

- 按下：`opacity → .7`（`[OFFICIAL]` 的降透明度，不换色）+ 内凹，`--pw-dur-sk` 一档。
- 扫光 `artShine` 900ms 一次（[20-surface.css:283](../chrome/art/20-surface.css#L283)），
  走伪元素 + `overflow:hidden` 的窗口，不碰按钮本身底色：
  `translateX(-180%→420%) + skewX(-18°)`（[30-motion.css:56-61](../chrome/art/30-motion.css#L56)），从左扫到右。
- 指针聚光：JS 只写 `--art-mx/--art-my` 两个变量，不碰任何几何属性
  （[art.js:219-235](../chrome/art/art.js#L219)），事件里只存坐标，真正写入合并进一条 rAF。
- 指针视差 `.art-tilt`：`perspective(760px) + rotateX/Y`（±3.2°）。
  目标由 `art.js` 的 `TILT_SEL = '.schemeopt, [data-tilt]'` 决定——配色页的卡是内置目标，
  别的卡想参与就在元素上标 `data-tilt`，不用改注入层。
  ⚠ 选择器必须**压过**页面侧的 `:hover { translateY }`，否则 3D 被平面变换顶掉；
  正解是把抬升**并进同一个矩阵**，不是抢优先级。
- 这颗演示按钮本身没有行为（只有一个 `pointerleave` 把倾斜角归零），点它只为演示手感；
  `/blank` 上那排空控件更是**一个 handler 都没接**。

## 7. 极光环境层的动

`#art-bg` 由 `art.js` 挂在 `<html>`/`<body>` 最前（`aria-hidden`、`pointer-events:none`、
`contain:strict`）：一层光晕 + 三条极光 + 两道光帘 + 细网格 + 纱 + 星尘 canvas + 颗粒 + 聚光。

- 文件分两叠：**静态皮肤** `10-tokens.css → 20-surface.css → 27-contrast.css` 常驻；**动效叠**
  `30-motion.css + art.js` 随「背景动效」开关。注入有两个入口——preload 的「早班车」（文档创建时
  就读 `.profile/ui.json` 并在 `<html>` 出现时挂：跨页快照拍在 load 那刻，晚一拍就没有背景）和主进程
  `dom-ready` 兜底。样式表 id：art 开为 `#hollow-art-css`，关为 `#hollow-skin-css`，两边靠它判重。
  `art.js` 用 `AbortController` 统一挂监听，`window.__ART_OFF()` 完整拆台（停 rAF、摘监听、撤
  `#art-bg` 与样式、清 `__artBooted`）；设置页开关走 `PW.ui.setArt`，主进程 `applyArtLive` 现场切换，
  不等重启。排查「切页闪白」「背景跟着内容挪一条边」，先读 `HollowHost.art` 与
  `window.__hollowArtEarly / __hollowArtAt`。
- 光晕只呼吸 `--art-aur-op` 这一个数：顶部光晕 = ×.55，关键帧从 ×.42 到 ×.62
  （[30-motion.css:47-52](../chrome/art/30-motion.css#L47)），周期 26s alternate、幅度 vmax 级——
  慢到「只在余光里活着」才算对。
- 星尘：**一颗 canvas + 预渲染光斑贴图**，单帧成本与元素数量无关；粒子数
  `clamp(30, W*H/34000, 64)`；`DPR` 上限 **1.25**（再高只是让氛围更糊，不是更清楚）。
- 形态跟着配色方案走（`--art-ember-shape`）：`mote / spark / bubble / snow / firefly`，
  决定的是**速度方向与半径**，不是颜色。
- 生命周期：`visibilitychange`、`blur`、`pagehide` 全部 `stop()`——窗口失焦时星尘没有观看价值，
  把 GPU 让给前台程序。回焦才 `start()`。
- 画布初始化在 DOM 解析完就做，**不等 idle**：跨页快照拍在 load 那一刻，晚一步星尘就会
  在淡入结束后才出现，背景看着「刷新了一下」。首帧约 10ms，换来背景层连续，值得。

## 8. 无障碍出口（必须能关）

三层，任何一层单独都够用：

1. 系统 `prefers-reduced-motion: reduce` →
   [30-motion.css:237-248](../chrome/art/30-motion.css#L237) 把 `html body *` 的
   animation/transition 压到 .01ms、`scroll-behavior:auto`、`.art-tilt` 复位、
   星尘 `display:none`；同时 `art.js` 根本不启动 rAF 循环（只画一帧静态）。
   `PW.reducedMotion` 为真时弹簧也收紧（§3）。
2. 外壳级：`--vt=0` / `HOLLOW_VT=0` 关跨页转场；`--art=0` / `HOLLOW_ART=0` / config `"art": false`
   只关「背景动效」（`30-motion + art.js`），静态皮肤仍常驻。设置页的「背景动效」开关会写
   `.profile/ui.json` 并由主进程 `applyArtLive` 现场挂/拆，下一次导航由 preload 读同一份文件；
   转场开关是启动档，设置页的 `#chipVt` 只显示读数并解释后果。这些开关只动注入层，`web/` 的字节一个不改。
3. 页面级出口：外观三档（auto/白天/黑夜）与配色方案在页面里就能切——
   这是「看起来不舒服」的出口。动效本身**不重复做开关**：Apple 侧的减少动态效果在系统设置里，
   历史批次的口径是不与系统抢同一个开关。

这一档的写法是「收紧」而不是「删掉」：HIG 说 Reduce Motion 时收紧弹簧以减少弹跳，
另一条口径说动效不能是唯一信息通道——所以**反馈保留、位移归零、颜色淡变继续**。
把整个 transition 删干净会让用户以为程序没反应。
四个系统开关在 JS 侧的读数是 `PW.reducedMotion` / `PW.reduceTransparency` /
`PW.increasedContrast` / `PW.appearance` + `PW.mode`，由 `hollow-boot.js` 的 matchMedia
实时同步（[hollow-boot.js:126-131](../web/assets/hollow-boot.js#L126)）。

`prefers-reduced-transparency: reduce` 与 `prefers-contrast: more` 另走一路
（`data-apple-transparency="reduced"` / `data-apple-contrast="more"`，
[pw-components.css:669-688](../web/assets/pw-components.css#L669)）：材质降级为实体、
描边与次要字加深。那是「质感与对比」的出口，不是「时间」的出口，两回事。

## 9. 反例清单（模板专门堵的坑）

| 别这么写 | 为什么 | 应该怎么写 |
| --- | --- | --- |
| `transition: all .3s` | 把 width/height/padding 一起动画化 → 每帧重排；还会偷偷动你不打算动的属性 | 逐条列：`transform .18s var(--pw-ease-out), box-shadow .18s ...` |
| `.a:hover{translateY(-3px)}` 之后再写 `.a.tilt{rotateY(…)}` | 后一条把前一条整个顶掉，抬升凭空消失 | 合并进同一个矩阵 |
| 同帧 `remove` 再 `add` 动画 class | 浏览器只看到最终态 = 没有动画，看着「时灵时不灵」 | 中间读一次 `offsetWidth` 强制回流 |
| 给位移动画写死 duration | 用户中途改向会硬抽一下（速度断层） | `PW.spring` + `redirect()` 续接 velocity |
| 用背景色变化表示「正在加载」 | 只有一个通道，色盲与高对比档读不出来 | 位置 + 颜色 + 文案三通道，或 spinner/骨架屏 |
| 入场动画 opacity 停在 0.5 | 半透明被 View Transition 拍进快照 → 整页「先灰一下再亮」 | 入场交给转场，页面首帧必须不透明 |
| 20 行菜单每行 +60ms 延迟 | 尾巴等 1.2s，读成卡顿 | 18ms 一级，10 行封顶不再加 |

## 10. 加载的四种说法

选择规则只有一句：**按「你知道多少」选，别按「哪个好看」选**
（`/motion` 页有四种可重播的样张，规格与口径见下表）。

| 情形 | 用什么 | 规格 | 为什么 |
| --- | --- | --- | --- |
| 在等排版、结构已知 | `.skeleton` | `fill-3 → fill-2 → fill-3` · 1.25s linear · 只动 `background-position` | 骨架的**形状必须等于真内容的形状**，否则内容到达那刻页面会重排一下 |
| 总量未知 | `.barsweep` | 42% 宽光带 · 1.5s 循环 + 「已用 N.Ns」读数 | 比转圈诚实：不说「快好了」，只说「在跑」，剩下的交给秒数 |
| 小动作、原地阻塞 | `.spinner` | 18px · 2px 环 · 顶色 accent · .8s linear | 按钮内用它必须**同时禁用那颗按钮并换文案**，否则用户连点三次 |
| 总量已知 | 真进度：4px 实色条 + 等宽读数 | 进度变化用 `--pw-dur-fast` 淡变，不做来回抽动 | 知道总量就给百分比；读数与轨道不同步就是假进度 |

两条禁令：**不许用骨架屏假装「已经好了」**，**不许用转圈说「快好了」**——它不知道。

## 11. 改完怎么验

1. 开 `/motion`，点「重播全部」：只应看到 `transform` / `opacity` 变化
   （DevTools → Performance，检查有没有 Layout / Paint 条）。
2. 系统开「减少动态效果」再走一遍 `/motion` 与 `/gallery`：画面必须彻底静止，
   但**状态反馈一个不少**（选中、加载、成败仍看得见）——这是那条口径的验收。
3. 用 `--art=0` 起一次：页面必须仍然是完整可读的设计系统（静态皮肤在、对比度地板在），只是没有极光动效；
   再用 `--mode=overlay` 起一次：窗控交给系统，颜色仍跟配色。
4. 在设置页拨一下「背景动效」开关：当前页极光层应立刻拆掉/挂上，`重新加载` 后状态保持（`.profile/ui.json`）。
5. `npm run check` + `npm run test`：静态门、作用域、路由单源一起过。
