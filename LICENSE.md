# 授权说明

本仓库分成三部分授权。**拿这个模板开新项目时，第一件事就是把下面的版权行换成你自己的。**

## 1. 本项目代码与文档 —— MIT

涵盖 `host/`、`chrome/`、`web/`（除 §2、§3 列出的第三方资产）、`docs/`、`scripts/`、`assets/`。

```
MIT License

Copyright (c) 2026 hollow-app contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

`assets/icon.png` 由 `scripts/make-icon.js` 生成，几何与 `web/assets/graphics/mark.svg` 一致，同属本节。

## 2. 字体 —— SIL Open Font License 1.1

| 文件 | 来源 | 授权全文 |
| --- | --- | --- |
| `web/assets/fonts/inter-var.woff2`、`inter-var-italic.woff2` | Inter（Copyright (c) 2016 The Inter Project Authors） | [`OFL-Inter.txt`](web/assets/fonts/OFL-Inter.txt) |
| `web/assets/fonts/han-sans-sc-*.woff2` | Source Han Sans / 思源黑体（Copyright 2014-2025 Adobe，Reserved Font Name 'Source'） | [`OFL-SourceHanSans.txt`](web/assets/fonts/OFL-SourceHanSans.txt) |

OFL 允许嵌入、修改、随作品分发，但**不得单独出售字体**，修改后的版本不得使用保留字体名（Reserved Font Name）。
打包进 zip 或安装目录属于正常嵌入，无需额外授权；**这两个 .txt 不要删**，`scripts/pack.ps1` 会把 `web/` 整层带上。

## 3. 图标 —— ISC

`web/assets/icons-sprite.js`：90 个 `<symbol>`，来自 **Lucide Static 1.69.0**（ISC License）。
本节即其授权全文，该文件头部注释也指向这里。

```
ISC License

Copyright (c) 2020 Lucide contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```

按 §2 的字体口径同理：图标可以随意用在你自己的项目里，出处说明留着即可。

## 4. 不在授权范围内的东西

- **Electron 不在仓库里**。它只是 `package.json` 的 devDependency；`pack.ps1 -WithElectron` 拷的是你本机
  `npm install` 下载来的运行时，那份运行时的授权由 Electron/Chromium/Node 自己管（MIT / BSD 系）。
- 文档里的 `[OFFICIAL]` / `[COMMUNITY]` / `[MARKETING]` / `[WEB]` 溯源标签指的是**数值口径的出处**
  （公开的设计规范文章、官方文档链接），本仓库不含任何 Apple 公司的原文、图片或代码。
- 配色方案（Everforest、Rosé Pine、Gruvbox、Ayu、Kanagawa、Catppuccin、Nord、Solarized、Bamboo、Claude）
  各自的项目名与商标归原作者；仓库里存的是**颜色值与派生规则**，`web/assets/themes/*.css` 顶部标了每套的出处。
  改这些主题文件时请把来源注释留着。

## 5. 商用与署名

商用、闭源、二次分发都可以。唯一实际义务是：**保留字体目录里那两个 OFL 授权文件**，
以及在你确实拷贝了 Lucide 图标时保留出处说明。
