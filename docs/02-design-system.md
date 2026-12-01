# 02 · 设计系统：token → 基座 → 组件 → 页面

这份文档写的是**规则**；每一条规则在样例页上都能当场看到效果。
看效果去 `/gallery`，查原因留在这里。

## 1. 四层，各司其职

| 层 | 文件 | 只允许写什么 | 禁止 |
| --- | --- | --- | --- |
| 裸值 | `web/assets/apple-tokens.css` | 一个数字一个色，外加溯源标记 | 出现任何选择器语义（`.card` 之类） |
| 基座 | `web/assets/pw-base.css` | 角色 token（`--pw-*`）、质感（`--sk-*`）、文字档、选中/划词契约、图标基线 | 具体控件长什么样 |
| 组件 | `web/assets/pw-components.css` | 组件语言：按钮、芯片、分段、页签、输入、滑条、下拉、列表行、开关、sheet、菜单、toast、banner、提示气泡 | 页面专属排版、页面 id |
| 页面 | `web/assets/hollow-pages.css` + 每页内联 `<style>` + 每页 `assets/pages/<页名>.js` | 版式（骨架、陈列台、规格表、色卡、样张）、窄屏档、减弱动效档 | 重新定义颜色与字号的字面值；页内写 `<script>` 或 `onclick=` |

规矩只有一条：**值只能往上走**。页面里出现 `#0a84ff`、`13px`、`0.35s` 这类字面值就是漏了——
它绕开了明暗档、绕开了配色方案、也绕开了 `--art-*` 那层皮肤。

溯源标记写在 token 行尾，四种档位：

- `[OFFICIAL]`：Apple 公布过的值（HIG / SF 字重表 / 官方色板）。
- `[COMMUNITY]`：社区实测出来的值（官方没公布，但各家实现一致）。
- `[MARKETING]`：只出现在宣传材料里的档位（如 17px 间距档），没进正式条款。
- `[WEB]`：为桌面 Web 场景自己定的（Apple 没有对应条款）。

`DM:NNN` 是当初整理这些摘录时的**行号**，那份摘录不进本仓库——看见它只表示
「这条有出处，出处在外部资料」，不要把它当成本仓库可跳转的路径。

## 2. 文字：十一档，没有第十二档

`apple-tokens.css:37-47` 是唯一的字号来源。基座把 size / leading / tracking / weight
成套转发成 `--pw-fs-* / --pw-lh-* / --pw-tr-* / --pw-fw-*`，**成对取用**，不许只拿 size。

| 档 | size/leading | tracking | 用途 | 样张 |
| --- | --- | --- | --- | --- |
| largeTitle | 34/41 | +0.012em | 只给营销页，程序里不用 | `/gallery` 文字档 |
| title1 | 28/34 | +0.014em | 页面主标题（每页最多一个） | 同上 |
| title2 | 22/28 | −0.012em | 区块标题 | 同上 |
| title3 | 20/25 | −0.023em | 卡片标题 | 同上 |
| headline | 17/22 | −0.026em | **weight 600**，小节标题、按钮内的强调 | 同上 |
| body | 17/22 | −0.026em | 正文默认档 | 同上 |
| callout | 16/21 | −0.020em | 图标默认档（`.ic` 就是这一档） | 图标节 |
| subhead | 15/20 | −0.016em | 列表副标题 | 同上 |
| footnote | 13/18 | −0.006em | 次级说明、桌面控件的默认字号 | 同上 |
| caption1 | 12/16 | 0 | 三级说明、时间戳 | 同上 |
| caption2 | 11/13 | +0.006em | 标签、计数、分组标题 | 同上 |

三条硬规矩：

1. **控件字号走 `--pw-ctl-fs`（= footnote 13）**，不跟页面正文走。桌面控件密度不同于 iOS。
2. **字重只有三档**：`--pw-fw-regular` 400、`--pw-fw-headline`（= headline 的 600）、
   `--pw-fw-strong` 700。出现 500/550 就是没走 token。
3. 同一行里**不许出现两档以上字号**。17 和 13 挤在一行，就是"按钮分配/字号不美观"那句投诉的真身。

划词契约在 `pw-base.css` §4.7/§4.8：正文类（`.desc / .note / .kv / .spec-table` 等）
`user-select: text`，控件类一律 `none`。新页面要能划选，加 `data-sel` 属性，别另写一套。

## 3. 间距 · 圆角 · 热区

- 间距：`--apple-space-unit` 8px 起，档为 4 / 8 / 12 / 17 / 24 / 32 / 48，段间 80。
  基座暴露成 `--pw-s-xxs … --pw-s-xl`。**17 是官方那档非整数间距**，别"顺手改成 16"。
- 圆角：`--pw-r-xs 5 / sm 8 / md 11 / lg 18 / xl 24 / pill 9999`。
  控件用 sm、卡片用 lg、药丸一律 pill。同一块面板里的圆角只能有一档。
- 热区：`--pw-tap` 44 是**手指档**，`--pw-tap-min` 28 是**指针档**（也是 `--pw-ctl-h`）。
  规矩是"扩大热区，不是把控件画大"：视觉尺寸可以小于 28，但可点区域必须 ≥28，
  靠 padding 或 `::before` 撑，不靠改 font-size。
- 手势：位移阈值 `--pw-hysteresis` 10px——没走够 10px 不算拖，防误触。

## 4. 质感（`--sk-*`）

`pw-base.css` 的「质感」节把"一块面怎么被光照"抽成 token：
`--sk-face-top / mid / bot`（面三段渐变）、`--sk-hl`（顶沿高光）、`--sk-shade / sh-1 / sh-2`（阴影）、
`--sk-press`（按下内凹）、`--sk-halo`（聚焦晕）、`--sk-rise / rise-hi`（抬升）、
`--sk-sink / sink-soft`（沉下）、`--sk-gloss / gloss-tint`（釉面）。

组件只写"我用哪个"，不写"我怎么算出来的"。于是极光皮肤层（`chrome/art/`）换一套光，
所有组件跟着换质感，**不用改组件一行**。这就是皮肤层和组件层必须分开的全部理由。

## 5. 按钮

母本 `pw-components.css` 「按钮」节。两个等价类名：`.pbtn`（正式名）与 `.btn`（短别名），
**同一份实现**，历史原因并存，新页一律写 `.pbtn`。

角色档（`:is(.pbtn, .btn).{gold,info,good,warn,violet,bad}`）各配一个 `--pb-hue`，
组件内部靠 `--pb-hue` 自己算 wash / wash-hover / ink 三个派生量：

| 角色 | 色源 token | 语义 |
| --- | --- | --- |
| （默认） | `--pw-accent` | 主操作，一屏最多一颗 |
| `.info` | `--pw-accent` | 与主操作同色但非主要 |
| `.gold` | `--pw-gold` | 值钱的、需要犹豫一下的 |
| `.good` | `--pw-success` | 会留下结果的确认 |
| `.warn` | `--pw-tx-warning` | 需要看一眼再决定 |
| `.violet` | `--pw-tx-code` | 代码/机器语义 |
| `.bad` / `.danger` | `--pw-danger` | 破坏性；`.danger.filled` 才是实心红 |

状态清单（少一个就是 bug）：`default / hover / :active / :focus-visible / .on / .filled / :disabled / .icon`。

八条口径：

1. **按下必须有反馈**：Touch Down（`pw-components.css` 「Touch Down」节）在 `pointerdown`
   就上 `:active` 形变，不等浏览器等 click。抬升靠 `--sk-rise`，按下靠 `--sk-sink`。
2. **按钮里的计数为空时整颗摘掉**，不要留一颗"看着有字其实空了"的钮。
3. **焦点不画方框**（拖条、开关、图标钮这类反馈在元件自身的控件），
   由 `:focus-visible` 母本统一决定谁该有环；这条被皮肤层和主题包各补过一次，
   堵法是母本里那条 `:not()`，见「无障碍」节。
4. **实心档的脸从 `--pb-hue` 起算，渐变只许往下压，不许往上提亮**。两条同因：
   `--pw-on-accent` 是拿平面 token 验收的，而像素上真正垫在字底下的是 `background-image`。
   历史写法混了 28% 白 → token 侧 4.6:1 的 accent 只剩 3.2:1（白字压 `#2c8eff`）；
   历史写法还从皮肤层的 `--art-a1` 起算 → **绕开 27-contrast**（那层补丁只写 `--pw-accent`），
   于是补丁压到 `#0070ec` 也没用，像素仍是 `#0077f8` = 4.22。
   顶亮交给 1px `inset` 白边，渐变只负责底部收暗；`--sk-gloss-tint` 同口径。
   **hover 的 `filter: brightness()` 同理**：它把最亮处再抬 6%，白字当场掉回 4.2 以下——
   悬停要"更亮"用 `saturate()`，明度不动。
   **扫光贴顶沿 2px 走，不覆盖字**：原来那条 42% 宽的斜带正好扫过第一行字，
   `.danger.filled` 实测最差簇 `#fda19c`（18% 像素）= 1.95:1。
5. **accent 当底色和当字色是两个 token，不许混用**。`--pw-accent` 是给实心块当地面的
   （压深到能托住白字），`--pw-tx-accent` 是给字当地色的。`.borderless`、链接、行内强调走后者；
   拿前者当字，native 黑夜档实测 2.5:1。同理角色档的字 = `color-mix(--pb-tx --pb-ink, --pw-ink)`，
   别在皮肤层把 `.danger` 的字写死成 `--pw-danger`（黑夜档红字压同色淡脸 = 3.6）。
   **脸跟 `--pb-hue`、字跟 `--pb-tx` 是两条线，接错就等于补丁没写**：上一版按钮的字混的是
   `--pb-hue`，皮肤层按 `--pw-tx-*` 压深过的四段因此一行都没落到按钮上——注释写着 4.85，
   像素读出来还是方案原色（catppuccin 白天「详情」4.23、ayu 白天 4.07、everforest 白天 4.48）。
   按钮和角色片都改读 `--pb-tx` 之后那几格全部自己过线，一行组件层改动抵掉四段皮肤层补丁。
6. **`--pb-ink` 只有一个数：中性档 0%、角色档 30%，不分白天黑夜**。曾经这里是一条阶梯
   （默认 30 / info 32 / violet 44 / good·warn 46 / gold 58 / bad·danger 62 + 白天档另值），
   拆掉它的证据是 11 套 × 明暗 = 22 档的实测对照，**中性档混 accent 全部越混越差、没有反例**：
   native 白天 15.1→(30%)11.6→(70%)5.7、native 黑夜 4.62→3.03、claude 白天 13.3→8.3、
   solarized 黑夜 1.81→1.71。原因很直白：中性档的 `--pb-hue` 就是 `--pw-accent`，
   拿 accent 当字色正是本节第 5 条禁的事。角色档的 hue 与 ink 本来就异色，混 30% 只降不升，
   各档的降幅差别（约 0.5~0.9）不足以撑起六条规则，因此统一 30%。
7. **现在的脸与悬停口径**：常态脸 = `color-mix(--pb-hue 12%, --pw-btn)`，
   悬停洗色中性 16% / 角色 18%；验收地板是常态 4.5~4.7、悬停 4.3。
   **改任何一档都要重跑像素扫描**（见 [03 §6 第 5 条](03-color-schemes.md)）。
8. **悬停是第二档底，不是把常态脸多洗几个百分点**：`--pw-btn-hover` 在 everforest / ayu /
   catppuccin 里是「同梯上一格」，比常态更贴 accent。只按常态验收的话，中性字会从 4.8 掉到 3.9
   ——鼠标一按就破线等于没修。27-contrast 因此给每套补 `--pw-btn-hover`，取值原则是
   **保留方案自己那一格的最大幅度**（往常态底回插到刚好过线），而不是压成和常态同色。
   已知边界 3 格（常态够 4.5、悬停够不到 4.3）：`ayu/白天 violet 4.53→3.94`、
   `catppuccin/白天 warn 4.53→3.96`、`catppuccin/白天 violet 4.51→3.94`——
   那三支色相本身是中调，洗 18% 就把脸拉到和字同一档亮度，再收洗色会毁掉悬停反馈，属于身份的账。

## 6. 其余控件（规格都在 `/gallery`，这里只写口径）

| 件 | 类 | 关键规格 |
| --- | --- | --- |
| 芯片/标签 | `.chip` `.pchip` | 高度 = 控件档；`.on` 实心 accent；带计数时计数用 caption2 |
| 分段 | `.seg` `.pseg` | 相邻段共享 1px 分隔；`--pw-ctl-h`；选中段 accent |
| 页签 | `.tabset > .tab` | 底部 1px 轨 + 2px 指示条；按下只下沉 1px，不缩放 |
| 开关 | `.pswitch` | 轨道色 `--pw-fill-3`，开 = `--pw-success`；滑块动效走弹簧 |
| 输入 | `.pfield` | 凹槽感（`--sk-sink-soft`）+ 聚焦光环；placeholder 用 `--pw-tx-3` |
| 滑条 | `.pw-range`（`.sm` / 默认 / `.lg`） | **全站唯一母本**。热区是整个控件高，拇指只用 box-shadow 反馈，不动宽高 |
| 原生 select | `select.pselect` | 由 `pw-select.js` 换成 `.psel > button.pselect + .psel-list`，并**补发 change** |
| 列表行 | `.prow` | 高 ≥44；分隔线按文字前缘内缩；尾部 disclosure 用 `--pw-ink-4` |
| sheet/抽屉 | `.psheet` `.psheet-x` | 时长 `--pw-dur-sheet`；遮罩与面板分别动 |
| 菜单 | `.more > .mpop`、`.pmenu > .pmenu-item` | 行步进 18ms 依次进场；勾选是裸符号不给圆底 |
| toast | `PW.toast` | **唯一的临时提示通道**；会消失是义务（带动作 8s，纯提示 4.2s） |
| banner | `PW.banner` | 行内提示条，`{title,text,actions[≤2],ms}`，12s 必消失 |
| 气泡 | `.pw-btip` | 只在 hover/focus 出现，`PW.hideButtonTip` 手动收 |

## 7. 页面版式

- 骨架：`body.hollow > header.pbar + main`，main 里放 `.wrap-narrow`（640）或
  `.wrap-wide`（1180）。**皮肤层的入场编排就认这一层结构**（`main` 的直接子块，
  只有一个包裹容器时往里看一层）。
- 面板：`.card`（自带 `h2` 强调竖条）、`.well`（内嵌槽）、`.plate`。
- 陈列台：`.stage > .cell`，一颗 `.cell` = 样例（`.box`）+ 名字（`.name`）+ 规格（`.spec`）+ 为什么（`.why`）。
  这套结构就是"样例即规范"的载体：`spec` 写数字，`why` 写原因。
- 规格表：`.spec-table`，`td.k` 是键列（等宽 + 次级字）。
- 计数/数值一律等宽数字（`font-variant-numeric: tabular-nums`），跳动时不推挤旁边的字。

## 8. 无障碍地板

- 对比度：正文 ≥4.5:1，三级字与大字 ≥3:1，且**运行时实测**（`hollow-samples.js` 的探针把
  `var(--pw-*)` 算成真实 rgb 再两两算 WCAG 相对亮度）。半透明一律先与底色合成再算。
  **交互态算独立的一档**：悬停面是 `--pw-btn-hover` 不是常态脸，地板取 4.3（见 §5 第 8 条）；
  只验收常态的补丁，鼠标一按就破线。
- 动效不能是唯一信息通道：选中除了颜色还要有左竖标/勾选，加载除了动条还要有文字说法。
- 键盘：模态把焦点送进对话框并归还给触发控件；`prompt` 直接落光标到输入框；
  空输入给确定按钮禁用态，而不是点完再弹"请输入名称"。
- 出口：`prefers-reduced-motion` → 位移换明暗、弹簧 bounce 归零、response 缩短；
  `prefers-reduced-transparency` → 质感降级为实心；`prefers-contrast: more` → 走 27-contrast 的加粗档。
  三条都在设置页有手动开关（不能只信系统）。

## 9. 想改这套系统？

先读 [05-extend.md](05-extend.md)。最短路径：**在组件层加规则，在页面层加样张，
然后跑 `npm run check`**——它会把"页面上写了但没人用的选择器"和"用了但没定义的 token"报出来。
