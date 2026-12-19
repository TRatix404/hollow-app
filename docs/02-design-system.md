# 02 · 设计系统：token → 基座 → 组件 → 页面

这份文档写的是**规则与规格**：每一条规则在样例页上都能当场看到效果。
样例页只保留示例本身（空白页面、空白控件），规格值和选用理由一律记在这里。
看效果去 `/gallery`，查规格和原因留在这里。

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

硬规矩：

1. **控件字号走 `--pw-ctl-fs`（= footnote 13）**，不跟页面正文走。桌面控件密度不同于 iOS。
2. **字重只有三档**：`--pw-fw-regular` 400、`--pw-fw-headline`（= headline 的 600）、
   `--pw-fw-strong` 700。出现 500/550 就是没走 token。
3. 同一行里**不许出现两档以上字号**。17 和 13 挤在一行，就是"按钮分配/字号不美观"那句投诉的真身。
4. 中文正文最小 13；12 以下只用于表格与图注，**11（caption2）封顶**，不许再小。
5. 同一段落里不换字族：拉丁走 Inter、汉字走思源黑（`assets/fonts/selfhost.css` 自托管），
   由字体栈自动分配——**不要手写 `font-family`**，正文一律 `--apple-font-text`。
6. 强调优先用字重（`--pw-fw-headline` 600）和留白，颜色是最后手段。

版式档的类名封装（[pw-components.css:650](../web/assets/pw-components.css#L650) 一组）：
`.ph1 / .ph2 / .ph3` = title1 / title2 / title3，其中 **`.ph3` 是 Regular 不是粗体**（Title3 档如此）；
`.phead` = headline 17/Semibold（唯一默认 Semibold 的档，小节标题、强调靠字重不靠颜色）；
`.pbody` = body 17（leading 是绝对值 22，中文换行靠它撑住，不是倍数）；`.pcap` = caption 12；
`.plabel` = 13 + `--pw-ink-2`，表单标签和它指向的控件同排、同高；
`.pnum` = `tabular-nums`，一切计数/价格/百分比/耗时（等宽数字 + 千分位，跳动时不推挤旁边的字）。

**文字角色与表面角色是两套 token**：`--pw-tx-*` 给"读"，`--pw-accent` / `--pw-danger` 给"按"。
同一句话里的"成功"用 `--pw-tx-success`，一颗能点的"成功"按钮用 good 档（脸混 `--pw-success`）——
混用两支就是 §5 第 5 条禁的事。对比度真值不许抄表：
配色方案 × 明暗档下每一格都不同，一切以运行时实测为准（见「无障碍地板」节）。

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

九档的分工口径：**满色块只留给主操作和破坏操作**，其余角色靠「同色淡面 + 同色字」分工——
淡面是 `color-mix` 混进**当前按钮脸**（`--pw-btn`），所以任何配色方案下都不会变成灰脸。

- `.primary`：一屏最多一颗，存在感来自「唯一」，多发就同时失效；破坏性动作绝不能拿 primary。
- 默认档：任何"会做点什么"的按钮都能用（抬升材质，升 + 亮面）。
- `.borderless`：工具栏里的低权重动作，透明面、hover 才浮出 `--pw-fill-4`；**别拿它当链接**——点击仍然执行操作时才用。
- `.danger`（淡面）：破坏但未确认可逆时用，视觉上比实心红"喊得轻一档"。
- `.danger.filled`：不可逆 + 需要弹窗确认的那一颗，满 `--pw-danger` + on-accent 字。实心红是"停一下"的信号，一屏一次。
- `.gold`："有价值但不是错误"的语义（收藏、评分、稀有度）；开关态整块变金。
- `.good`：成功语义的可点版本。只是陈述就用文字 + `--pw-tx-success`，别拿按钮冒充。
- `.warn`：提醒但放行。橙色在浅档对比度天然偏低，所以字色混进 ink 而不是纯橙（就是 `--pb-ink` 那 30%，见第 6 条）。
- `.violet`：中性偏"技术"的分类色，区分不同类别的动作，不承担好/坏语义。
- `.info`：accent 的淡面版——想要 accent 的存在、不想要 primary 的"必须点"压力时用这一档。

尺寸档（数值按组件层现状核对过；`.pbtn` 的构成见 [pw-components.css:21](../web/assets/pw-components.css#L21)，
`--pw-ctl-*` 的定义见 [pw-base.css:156](../web/assets/pw-base.css#L156)）：

| 档 | 实际值 | 什么时候用 |
| --- | --- | --- |
| 默认 `.pbtn` | 高 28 · 字 13 · 圆角 8 · 左右内距 12 · 图标间距 8 | 桌面控件档；热区不足 44，只放在鼠标为主的位置 |
| `.small` | 与默认档等高/字/圆角，**仅左右内距收到 8**（`--pw-s-xs`） | 留作"这一排刻意收紧"的语义（[pw-components.css:111](../web/assets/pw-components.css#L111)）；高度字号没有区别 |
| `.xl` | 高 44（`--pw-tap`）· 圆角 `--pw-r-xl`(24) · 字 17 + Semibold | 页面上唯一的"下一步/开始"大动作、sheet 主按钮、触屏直戳 |
| `.icon` | `min-width` 28 正方形、`padding:0` | 纯图标按钮**必须有 `aria-label`**——没有文字兜底，无障碍名只能来自 aria-label/title |

按钮内图标走 16px（`--pw-ctl-ic`）、与文字 gap 8；图标只给"认得出的动作"（保存、刷新、下载），
自造含义的图标反而增加读解成本。

状态清单（少一个就是 bug）：`default / hover / :active / :focus-visible / .on / .filled / :disabled / .icon`。

十条口径：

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
9. **禁用 = 降透明，不是涂死灰**：`:disabled` 是 `opacity .4` + `cursor: default`
   （[pw-components.css:68](../web/assets/pw-components.css#L68)），保留原角色色的形状、只让它"退到后面"，
   比一块灰底更容易看出它本来是什么。按下同理：`:active` = `opacity .7` + `--sk-sink-soft` + `translateY(1px)`，
   按下态在 `pointerdown` 就上（第 1 条 Touch Down），opacity 的淡入走 `--pw-dur-fast` 而不是零时长。
10. **开关态 `.on` 必须双通道**：满 accent + `--sk-gloss-tint` + `--sk-rise`、形状不变，字色只认
    `--pw-on-accent`（角色档整块换 `--pb-hue`、字走 `--pw-on-hue`）；而且必须**同时改文案或图标**（"开/关"互换），
    单靠颜色不算表达完。

## 6. 其余控件（规格与判据逐档在这里）

样例页只留示例与类名，规格值和选用判据从页面迁进了本文档。下表是一句话索引，细节看分节。

| 件 | 类 | 关键规格 |
| --- | --- | --- |
| 芯片/标签 | `.chip` `.pchip` | 高度 = 控件档；`.on` 实心 accent；带计数时计数用 caption2 |
| 分段 | `.pseg`（药丸档）/ `.seg`（描边共边档） | `.pseg` 选中＝药丸滑过去 + 变墨色（不加粗）；`.seg` 相邻段共 1px 分隔、选中满 accent |
| 页签 | `.tabset > .tab` | 底部 1px 轨 + 2px 指示条；按下只下沉 1px，不缩放 |
| 开关 | `.pswitch` | 轨道色 `--pw-fill`，开 = `--pw-success`；滑块动效走弹簧 |
| 输入 | `.pfield` | 凹槽感（`--sk-sink-soft`）+ 聚焦光环；placeholder 用 `--pw-tx-3` |
| 滑条 | `.pw-range`（`.sm` / 默认 / `.lg`） | **全站唯一母本**。热区是整个控件高，拇指只用 box-shadow 反馈，不动宽高 |
| 原生 select | `select.pselect` | 由 `pw-select.js` 换成 `.psel > button.pselect + .psel-list`，并**补发 change** |
| 列表行 | `.prow` | 高 ≥44；分隔线按文字前缘内缩；尾部 disclosure 用 `--pw-ink-4` |
| sheet/抽屉 | `.psheet` `.psheet-x` | 时长 `--pw-dur-sheet`；遮罩与面板分别动 |
| 菜单 | `.more > .mpop`、`.pmenu > .pmenu-item` | 行步进 18ms 依次进场；勾选是裸符号不给圆底 |
| toast | `PW.toast` | **唯一的临时提示通道**；会消失是义务（带动作 8s，纯提示 4.2s） |
| banner | `PW.banner` | 行内提示条，`{title,text,actions[≤2],ms}`，12s 必消失 |
| 气泡 | `.pw-btip` | 只在 hover/focus 出现，`PW.hideButtonTip` 手动收 |

### 6.1 芯片与标签：`.chip` vs `.pchip`

两颗胶囊看着像，语义不同：**`.chip` 是过滤开关**（点它改变看到的内容，页面层
[hollow-pages.css:160](../web/assets/hollow-pages.css#L160)），**`.pchip` 是状态标签**
（只陈述、贴在标题旁或行尾；因为不可点，所以不给 `cursor:pointer`）。开关态一律整块角色色 + on-accent 字。

- 公共骨架：`min-height` = `--pw-tap-min`(28)、`padding: 0 10px`、胶囊圆角、footnote 13。
- `.chip`：面 = `--pw-fill-3` + `--sk-gloss` + `--sk-rise`；`.on` = 满 `--pw-accent`；
  按下 = 下沉 1px + `--sk-sink-soft`（点下去面从"凸起"换成"内凹"，抬起时回到凸起）；
  `prefers-reduced-motion` 下位移归零、材质变化保留。
- 角色档 `.chip.{gold,good,warn}`（[pw-components.css:213](../web/assets/pw-components.css#L213)）：
  面 = `--pb-hue` 20% 混进 `--pw-fill-3`，字 = `--pb-tx` **30%** 混进 `--pw-ink`
  ——历史上这里是 66%，与按钮同一把尺砍回 30%（芯片是 11~12px 小字，地板 4.5，66% 混色在
  everforest/catppuccin 白天实测只有 3.4）。`.on` = 整块满 hue。多个过滤开关各用自己的角色色，
  一眼看出开着的是哪一类；焦点环也换本档色。
- `.pchip`（控件层，[pw-components.css](../web/assets/pw-components.css)）：`--pw-btn` 脸 + gloss + rise；
  `.on` = 满 accent；带计数时计数用 caption2。状态档 `.pchip.{gold,good,warn}` 与 `.chip` 同口径：
  底色 20% 混入 hue、字色 30% 混入 `--pw-ink`。
- 按钮专用墨：`--pw-btn-ink`（27-contrast §13）给卡外的 `.pbtn` 单独兜对比度；没给值时回退
  `--pw-ink`。正文的 `--pw-ink` 不跟着改。
- 进度件：`.pmeter > i`（常态 accent / `.done` success / `.err` danger / `.indet` 来回扫）+
  `.pmeter-meta`（`.pct` / `.when`）；只表达「已知总长」的活儿，未知总量用 `.barsweep`。
- 顶栏工具簇：`.toolnav` 与 `.grow` 配合，把设置等工具页入口靠右钉住（形状仍由 `pages/nav.js` 生成）。
- 隐藏与空态：`hollow-pages.css` 里 `[hidden]{display:none!important}` 一次收口（带 `display:flex`
  的卡片不会被 UA 规则漏掉）；`.card[hidden]`、`.result:empty`、`.empty`、`.well.plain{border:0}`。

### 6.2 分段控件 · 页签 · 独立分段

分段控件的选中**不是换背景色，是一块药丸滑过去**（[pw-components.css:233](../web/assets/pw-components.css#L233)）：
轨道 = `--pw-fill-4` 凹槽（`--sk-sink-soft`、padding 2），药丸 = `--pw-fill` 凸台（gloss + rise，`top:2px` /
`height:calc(100% - 4px)`），位移由 `PW.layoutPills(true)`（[hollow-boot.js:304](../web/assets/hollow-boot.js#L304)）
写 transform：**X 走弹簧、Y 走短淡变**——允许换行且药丸跟着行走（上一版只量 X、用 `top/bottom` 拉满轨道，
选项一换行药丸就跨在两行上、把"45 分钟"拆成"45 分 / 时"两截）。

- 选中那一格**只变墨色、不加粗**：加粗改字宽，药丸量到的宽度跟着变，点一下整排文字就抖。
- 项规格：高 `--pw-ctl-h`(28)、字 `--pw-ctl-fs`(13)、圆角 `--pw-ctl-r`；按下 = `opacity .7`。
- 容量判据：同一层级的互斥视图切换、**2~5 项**用分段；超过 5 项改下拉，别挤成两行。
- 页签 `.tabset > .tab`（页面层，[hollow-pages.css:114](../web/assets/hollow-pages.css#L114)）：
  底部一条 1px `--pw-line` 轨；选中 = 下沿 2px accent（`inset 0 -2px`）**+ headline 字重**——页签没有药丸
  量宽，加粗不抖，这跟分段相反；按下只下沉 1px、不缩放（Pressed Surface 口径）。页签只切本页内容，不改地址。
- 独立分段 `.seg`（[hollow-pages.css:130](../web/assets/hollow-pages.css#L130)）：1px `--pw-line` 描边、
  首尾 `--pw-r-sm`、中间共边（`.seg + .seg` 去掉左竖线）、选中满 accent。
  当药丸动画不适用（按钮要排在两行里、或要贴着一张卡片的边）时的替代写法，给"密度"这类一次性偏好。
- 选型口径：内容分区多、每区信息量大 → 页签；互斥的筛选条件 → 分段。

### 6.3 开关 `.pswitch`

iOS 开关：轨道是凹槽、滑块是带亮面的实体凸台。**开关是"立即生效"的控件：不要给它配一个"保存"按钮。**

- 尺寸：46×28、胶囊圆角（[pw-components.css:598](../web/assets/pw-components.css#L598)）；
  滑块 24×24、`left/top: 2px`，面走主题档 `--pw-thumb`（原生 = 白）+ gloss + rise；
  开态位移 `translateX(18px)`、走弹簧。
- 轨道：常态 `--pw-fill` + `--sk-sink-soft`；开 = `--pw-success`（各配色方案的官方绿，
  native 档 = systemGreen 明暗两档，不拿自定义色）。**轨道颜色必须淡变**（`--pw-dur-fast`）：
  滑块是弹簧、颜色硬跟不上，就成了"轨道瞬间变绿、滑块还在半路"。
- 热区：用 `.pswitch-hit` 把 46×28 的可见控件补到 44×44（[pw-components.css:621](../web/assets/pw-components.css#L621)）——
  扩大热区，不是把控件画大。
- 状态 = 滑块位置 + 轨道颜色**两个通道**，行内文字再用「开/关」说一遍；
  JS 必须同时切 class 和 `aria-checked`——只切 class 的话外观对了语义没对，读屏会一直播报错误状态。

### 6.4 输入 · 搜索 · 下拉 · 滑条

输入框是"嵌进面板里的槽"，所以用凹影（`--sk-sink-soft`）不用抬升——与按钮同一套材质、反方向。

- `.pfield`（[pw-components.css:274](../web/assets/pw-components.css#L274)）：`min-height: --pw-tap`(44)、
  `padding: 8px 12px`、面 `--pw-row`、圆角 `--pw-r-sm`、body 字号。占位字 = `--pw-tx-3`
  （原生档就是 Apple 官方 placeholder 两档）。聚焦：常态**已经铺好的透明环**淡进颜色、
  offset 从外 2px 收到内嵌 -1px（[pw-components.css:291](../web/assets/pw-components.css#L291)），
  不会出现"框凭空出现"。多行给 `textarea` 加同一个类即可，边框与焦点环同款。
- 搜索 `.psearchwrap > .pfield.psearch`：胶囊圆角（DM:443-447，搜索框必须长得像搜索框）；
  放大镜绝对定位在框内左缘 12px + 垂直居中（只给 `left` 不给 `top`，图标在 `display:block` 的包裹里会掉到左上角），
  文字 `padding-left: 38px`。别用 emoji 冒充图标。
- 下拉 `select.pselect`：`pw-select.js` 自动换成 `.psel > button.pselect + .psel-list` 并补发 change；
  **原生 select 留着当数据源**——脚本挂掉时页面仍然能选、表单仍然能提交。
  列表宽 `min-width:100%` / `max-width: min(360px, 92vw)`、高限 268px。
- 滑条 `.pw-range` 三档（全站唯一母本，定义见 [pw-components.css:318](../web/assets/pw-components.css#L318)）：

| 档 | 拇指 | 凹槽 | 控件高 | 什么时候用 |
| --- | --- | --- | --- | --- |
| `.sm` | 18 | 5（hover 6 / 按下 7） | 26 | 顶栏那种 70~76px 的短行程：拇指再大就吃掉可拖距离 |
| 默认 | 20 | 6（hover 7 / 按下 8） | 26 | 常规参数 |
| `.lg` | 24 | 7（hover 8 / 按下 9） | 30 | 要精确读数的场景（评分、严重度），拇指再小就戳不准 |

  反馈只动 box-shadow 与轨道高度（hover 轨道 +1px、按下 +2px），**拇指宽高永远不动**——动宽高会把拇指推歪；
  拇指光晕：hover `0 0 0 4px`/16%、按下 `7px`/22%、聚焦 `5px`/30%。热区是整个控件高，不是拇指大。
  进度：webkit 没有"已走那一段"伪元素，百分比由 JS 写 `--p`，**全局委托自动填**、并同步写到父元素上
  （[hollow-boot.js:551](../web/assets/hollow-boot.js#L551)：以前各页自己写 rangeFill，新拖条忘了挂就永远是 0%）；
  Firefox 走 `::-moz-range-progress`。
  `.bare`：只留拇指，凹槽与刻度尺由外层画——一套"双件套"；外层轨道必须读**同一个 `--p`** 才能对齐进度
  （这正是全局委托连父元素一起写的原因）。

### 6.5 列表行 · 抽屉

- `.prow`（[pw-components.css:516](../web/assets/pw-components.css#L516)）：`min-height: 44`（热区；
  行高由内容撑开时也别低于它）、`padding: 0 12px 0 16px`、面 `--pw-row`。分隔线**只有一档粗细**
  （1px `--pw-line`）且按**文字前缘内缩**（`left: 16px`，DM:475-481）。
  `.sub` = footnote + `--pw-ink-2`；尾部箭头 `.disc` = `--pw-ink-4`（quaternary 级——只表达"可点"，不承担信息）。
  选中 = `--pw-fill-3` + inset 2px accent 左条；hover = `--pw-fill-4`。一行最多一个动作，多余的收进「更多」。
- `.psheet`（[pw-components.css:540](../web/assets/pw-components.css#L540)）：边界靠**背景比页面底亮一档**
  （`--pw-panel`，DM:485-488），`box-shadow: none !important`——深色模式加阴影是错的（DM:707）；
  拿阴影当深度、浅色档下 sheet 与页面底同色时根本没有边界。顶角 `--pw-r-xl`；
  grabber = 36×5 胶囊（separator 色）。头部 `.psheet-h` = title3 20/**Regular**（Title3 不是粗体）。
  关闭 `.psheet-x`：**左上**、裸 ×、`--pw-ink-2`、包在 44×44 热区里、hover 才给 fill、按下 `.7`——
  **永不涂红**（关闭不是破坏性操作，涂红会把"退出"读成"删除"），且不能与被关内容共用点击区。

### 6.6 浮层菜单：`.more` 与 `.pmenu`

工具栏的「更多」是**纯 ellipsis 图标**（MoreHorizontal，DM:360/652），不带"更多"二字，
20pt 图标包在 44 热区里（DM:655）。「更多」里放低频动作；**主操作永远摊在工具栏上，不要藏进汉堡**。

- `.more > .mpop`（[pw-components.css:784](../web/assets/pw-components.css#L784)）：
  `min-width: 216px`、`max-width: min(360px, 92vw)`、`padding: 5px`、距触发钮 6px（`top: calc(100% + 6px)`）；
  面 = `--pw-row` + 1px separator 边框 + hairline 环、圆角 `--pw-r-lg`。
  菜单项不是链接也不是小按钮：它们是浮层里的一行行文字，所以**底、材质、光影全拿掉，hover 才给一层 fill-3**；
  项高 `--pw-ctl-h`、字 13、圆角 `--pw-r-sm`。开关项 `.on` = `--pw-fill` + accent 字通道；
  破坏性项用红字（`--pw-tx-danger` 80% 混 ink，历史批次）；分组标题 `.grp` = caption2 + `--pw-ink-2`；
  ≤640px 改成从触发钮向左展开、项回到能戳的 44 高 + subhead 字号。
- `.pmenu > .pmenu-item`（[pw-components.css:571](../web/assets/pw-components.css#L571)）：
  `--pw-menu` 材质底 + 1px separator 边框 + hairline 环——浅色档下"更亮"没有空间，不补这条官方
  separator 就完全看不出边界。项高 `--pw-tap`(44)、字 callout 16、行步进 18ms 依次进场（见 04）。
  选中项 = 蓝字（`--pw-tx-accent` 80% 混 ink）+ **裸 checkmark**（`.chk` 靠 `margin-left:auto` 顶到行尾），
  不给圆底：iOS 的勾选就是裸符号。多选项勾在左侧，且**勾位常驻**——未选时占位不摘除（宽度不跳），
  否则每次勾选整列文字左右跳一下；配 `role="menuitemradio"` / `menuitemcheckbox` + `aria-checked`。
- 临时浮层一次只有一个：⋯ 菜单、自定义下拉、自绘右键菜单、提示气泡互斥，模态一开它们先走
  （pw-dialog.js「临时小信息一次一个」口径）。

### 6.7 提示层 `PW.*` API（不是样式类）

全程序唯一实现在 `pw-dialog.js`，页面不要自己拼浮层。时长义务见上表；**选哪一条的判据**：

- `PW.toast(msg, {err, action, ms})`：**"已经做完了"的回执**，自动消失、不打断，可挂一颗动作钮。
  需要用户决策的事不许用 toast 说。
- `PW.banner({title, text, ms, actions})`："发现了什么，你可以决定要不要处理"——比 toast 停留久、比 dialog 轻。
  z 序低于遮罩与 toast（对话框开着时它必须让路）；toast/banner 同时出现时 toast 往上抬一档
  （`body.has-banner` + `--pw-banner-h`），不叠成一坨。
- `PW.alert(title, msg, ok)`：只通知、不需要选择。阻断、单按钮、回车确认、Esc 等于 OK；
  文案第一行说清"发生了什么"。队列保证**一次只有一个**（HIG：never more than one alert；
  上一版两个 confirm 撞车时后一个直接被吞）；alert 一开，正挂着的按钮浮窗必须走（popover 之上只允许 alert）；
  alert 里不放 ×（退出语义由按钮承担）。
- `PW.confirm(title, msg, ok, {cancel, danger})`：**不可逆操作前必须弹窗确认**（删除、覆盖、清空）；
  返回 `Promise<boolean>`，`danger` 把确认钮涂红。
- `PW.prompt(title, msg, value, ok)`：就地补一个短输入（重命名），返回 `Promise<string|null>`、null = 取消。
  **长表单别塞进弹窗，那是页面该干的事**。光标直接落进输入框；空输入给确定钮禁用态。
- `PW.canReveal / revealExport / pickDir`：桌面宿主专属（IPC `revealPath` / `pickDir`，白名单内）。
  在浏览器里打开会明确说"这条要在宿主里才有"，**不静默失败**。
- 平台层小件（`hollow-boot.js`）：`PW.bootPage(opt)` 做药丸定位 + 程序记忆挂接 + ready 标记；
  `PW.mountSchemeGrid(grid, opt)` 画 11 套配色色卡（`PW.schemeCards` 是官方 hex 数据），点选直接
  `PW.setScheme` 并同步 `hollow-theme-change`。样例层的 `hollow-samples.js` 不再拥有这些平台能力。
- 宿主偏好与推送（有宿主时）：`PW.ui.setArt(bool)` → Promise `{ok, art, error}`（写 `.profile/ui.json`
  并现场挂/拆动效层）；`PW.hostArt` 是最新结论；`PW.onPush(ch, fn)` 订阅 `host:push` 频道；
  `PW.handHostCaps()` 在 boot 早期自动调用，也可重复调用（幂等）。
- 提示格式：`PW.fmtBytes(n)`（1024 进制，三位有效）与 `PW.fmtDur(sec)`（秒 / 分钟 / 小时），
  进度与倒计时共用一套说法。
- `PW.dropZone({ accept, label, hint, onFiles })`：`accept` = 扩展名后缀数组；`onFiles(收下数, 拒收数)`。
  拖文件进窗口时盖一层全屏提示；`dragleave` 后**留 120ms 再收**（拖过子元素也会发 dragleave，
  要等紧跟的 dragenter，否则闪）。这一层只解决"拖进来看得懂"，**页面里仍要有点击选择的入口**——
  触屏和键盘没有拖拽。
- `data-tip` / `title`：提示层引擎统一处理（悬停满 **500ms** 才弹，扫过不误弹；移开/按下/滚动/
  改窗口/Tab 走/Esc 即收，`PW.hideButtonTip()` 手动收）。内容 = 一句话解释"这一点会发生什么"；
  **长说明写进页面正文，不写进 tooltip**。

### 6.8 图标

来源 Lucide Static 1.69.0（ISC 许可），随包内联成一张 sprite（`icons-sprite.js`，90 个符号），
页面用 `<svg class="ic"><use href="#i-名字"></svg>` 引用——**不引外链、不用 emoji、不用图标字体**。

- 基线：20px、`stroke-width: 1.75`、颜色永远继承 `currentColor`（[pw-base.css:395](../web/assets/pw-base.css#L395)），
  所以它不会在暗档里"白成一片"。`fill:none` / `stroke:currentColor` 必须写在引用端：
  `<symbol>` 只装了 Lucide 的子图元，而 SVG 默认是 fill:black、stroke:none。
- `.ic-sm` = 12px（caption 档旁配 small）；控件里的图标统一收到 16（`--pw-ctl-ic`）。
  缩放不跟着改 `stroke-width`：它是 24 viewBox 里的单位，图元缩小时自然变细（weight 跟随文字）。
- 语义图标（成功/警示/破坏/信息）颜色取 `--pw-tx-*` 角色，**不写 hex**；
  图标 + 颜色 + 文字三通道一起说状态。
- 分工：装饰性图标 `aria-hidden="true"`（读屏念出"叉号"毫无帮助，反而吵）；
  只剩图标时（纯图标按钮）**必须补可访问名**；图标与文字同行 gap 8。

## 7. 页面版式

- 骨架：`body.hollow > header.pbar + main`，main 里放 `.wrap-narrow`（640）或
  `.wrap-wide`（1180）。**皮肤层的入场编排就认这一层结构**（`main` 的直接子块，
  只有一个包裹容器时往里看一层）。
- 面板：`.card`（自带 `h2` 强调竖条）、`.well`（内嵌槽）、`.plate`。
- 陈列台：`.stage > .cell`，一颗 `.cell` = 样例（`.box`）+ 类名（`.name`）。网格 `minmax(210px, 1fr)`
  （`.tight` 150 / `.wide` 300），`.cell` 圆角 `--pw-r-md`、悬停升 1px + hairline 环；`.box` `min-height: 42px`。
  原先挂在格子里的规格（`.spec`）与理由（`.why`）已迁进本文档——页面只保留示例本身，加控件的人来 §5/§6 查。
- 面板数字：`.card` = `--pw-panel` + hairline 环 + `--pw-r-lg`，卡间 12、卡内 gap 12、内距 16/18；
  `.well` = `--pw-fill-3` + 环 + `--pw-r-md`。**层级只到两级**（页面底 → 卡 → 槽），第三级面板会读成"另一个窗口"。
- 规格表：`.spec-table`，`td.k` 是键列（等宽 + 次级字）。
- 计数/数值一律等宽数字（`font-variant-numeric: tabular-nums`）+ 千分位，跳动时不推挤旁边的字。

## 8. 无障碍地板

- 对比度：正文 ≥4.5:1，三级字与大字 ≥3:1，且**运行时实测**（`example/web/assets/hollow-samples.js`
  的 `HB.contrast / HB.resolved` 探针把 `var(--pw-*)` 算成真实 rgb 再两两算 WCAG 相对亮度）。半透明一律先与底色合成再算。
  **交互态算独立的一档**：悬停面是 `--pw-btn-hover` 不是常态脸，地板取 4.3（见 §5 第 8 条）；
  只验收常态的补丁，鼠标一按就破线。卡外按钮吃 `--pw-btn-ink`（27-contrast §13），不是正文墨。
- 动效不能是唯一信息通道：选中除了颜色还要有左竖标/勾选，加载除了动条还要有文字说法。
- 焦点环口径：**2px accent、offset 2px**，且常态先铺一圈**透明环**、聚焦时颜色淡进来——焦点不"凭空出现"；
  只对 `:focus-visible` 生效，鼠标点击不留环。覆盖面不止按钮：`.chip / .tab / .seg / .pchip / .pmenu-item /
  .psheet-x / .pseg button / .star` 全部同款（[pw-components.css:133](../web/assets/pw-components.css#L133)），
  少盖一类，键盘用户在那一类上就是瞎的。
- 键盘：模态把焦点送进对话框并归还给触发控件；`prompt` 直接落光标到输入框；
  空输入给确定按钮禁用态，而不是点完再弹"请输入名称"。
- 减弱动效的粒度：HIG 的口径是收紧弹簧、**不是砍掉反馈**——位移归零（`:active` 下沉、cell 悬停位移都去掉），
  颜色淡变保留；动效不能是唯一的信息通道，所以 reduced 档不许把状态说明一起删掉。
- 出口：`prefers-reduced-motion` → 位移换明暗、弹簧 bounce 归零、response 缩短；
  `prefers-reduced-transparency` → 质感降级为实心（一块表面的亮度取决于背后内容，WCAG 无法保证对比度，所以必须有出口）；
  `prefers-contrast: more` → 走 27-contrast 的加粗档（`chrome/art/27-contrast.css` 专管这一档：只提亮信息面、
  描边加粗，不动内容网格）。三条都在设置页有手动开关（不能只信系统）。
- 验收办法（每次加控件都跑一遍）：**只用 Tab / Enter / Esc 把样例页走一遍**——
  焦点必须可见、顺序必须从上到下从左到右、Esc 必须能关掉任何浮层。

## 9. 想改这套系统？

先读 [05-extend.md](05-extend.md)。最短路径：**在组件层加规则，在页面层加样张，
然后跑 `npm run check` 与 `npm run test`**——静态门会查语法/作用域/token/死选择器，
门5 会查页面是否仍由路由表单源登记。
