# Auto Group Tabs 个人修改版

本仓库基于 [marwincn 的开源 Chrome 扩展 Auto Group Tabs](https://github.com/marwincn/auto-group-tabs) 1.1.10 版修改，由 [scut204](https://github.com/scut204) 维护，供个人在多台 Mac 上使用。原项目采用 [MIT 许可证](LICENSE)，原作者版权声明为 Copyright (c) 2021 marwin。感谢原作者和其他贡献者。

原项目支持按域名、二级域名或自定义规则自动分组。[Chrome 网上应用店](https://chrome.google.com/webstore/detail/auto-group-tabs/mnolhkkapjcaekdgopmfolekecfhgoob) 提供的是原版。要使用下面的修改，请下载本仓库的扩展包。

## 个人修改

- 自动分组时，将新加入的标签页移到组内最右侧，并将该组移到标签栏最右侧。
- 在扩展弹窗中增加「是否显示分组名称」开关。关闭后，新建分组时不再自动填写名称。
- 按窗口和分组规则查找已有分组，让没有标题的分组也能被重复使用。

## 在另一台 Mac 上安装

1. 用有权访问此私有仓库的 GitHub 账号登录，打开[最新发布页](https://github.com/scut204/auto-group-tabs/releases/latest)，在 Assets 中下载 `auto-group-tabs-chrome.zip`。页面上的 Source code 是源码包。
2. 解压后，把 `auto-group-tabs-chrome` 文件夹放到长期保留的位置。打开这个文件夹就能看到 `manifest.json`。
3. 在 Chrome 地址栏输入 `chrome://extensions/`，打开「开发者模式」，点击「加载已解压的扩展程序」，选择上一步的文件夹。
4. 点击工具栏中的扩展图标，确认弹窗里有「是否显示分组名称」开关。如果已安装原版，建议先停用原版，以免两个扩展同时调整标签页。

扩展包不包含这台 Mac 上保存的浏览器设置或个人分组规则。安装后请核对分组策略。更新时，将新版解压到原位置，再到扩展管理页点击该扩展的重新加载按钮。

## 从源码构建

在装有 Node.js 和 npm 的 macOS 或 Linux 环境中，进入仓库根目录，依次运行以下命令。

```sh
npm install
npm run build
```

构建完成后，在 Chrome 扩展管理页加载生成的 `build/` 文件夹。
