# 参数化模型库

一个适合用 GitHub Pages 发布的静态模型库。浏览器内的 OpenSCAD WebAssembly 负责重算，站点不需要应用后台。

## 站点目录

GitHub Pages 的发布源使用 `main` 分支的 `/docs`。默认入口是模型目录，配置器可通过 `configurator.html?model=模型ID` 直接打开已收录的可配置模型。页面使用相对路径，支持在仓库名子路径下运行。

## 新增模型

1. 选择一个唯一英文 ID，如 `cable-guide`。
2. 将独立的 OpenSCAD 源文件、默认 STL 和截图分别放入 `docs/models/`、`docs/examples/`、`docs/photos/`，三个文件都使用该 ID 作为文件名。
3. 在 `docs/catalog.json` 复制一项，设置名称、说明、分类和参数。每个参数的 `key` 应与 SCAD 顶层赋值一致。参数默认值与默认 STL 应对应。
4. 提交并推送。对于启用了分支发布的 Pages，GitHub 会自动更新站点。

目录中的 SKADIS 条目链接到 Kong 3D 的 MakerWorld 原页。具有再发布授权的模型可按上面的方式添加；第三方原页条目只需填写名称、分类、简介、作者与 `source` 链接。

OpenSCAD WASM 的来源和许可证见 `docs/vendor/`。
