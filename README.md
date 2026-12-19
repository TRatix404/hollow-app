# hollow-app

hollow-app 是基于 Electron 的桌面应用外壳模板。仓库默认提供空壳程序 `shell`，包含空白首页、可删除的范例页和设置页；`example/` 是完整样例程序。两者共用宿主、注入层、设计系统、页面路由、版式原语与校验脚本。

## 运行

```powershell
npm install
npm start            # 空壳程序
npm run start:example
npm run check        # 页面、脚本与样式静态检查
npm test             # 结构、分层与边界自检
```

`shell` 删掉 `web/example.html` 后仍是完整空壳，顶栏范例入口会自动隐藏。更完整的说明见 `example/` 中的样例页与脚本注释。
