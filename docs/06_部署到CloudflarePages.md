# SyCare 部署与验收

[作品官网](https://sycare.pages.dev/)和[正式 App](https://sycare.pages.dev/app/)同属 Cloudflare Pages 项目 `sycare`。对外分享根地址。手机用户点 Download app，再点 Open SyCare，进入 `/app/` 后添加到主屏幕。安装清单保留原应用标识，启动地址和范围均为 `/app/`。

## 更新前端

推送到生产分支 `main` 会触发 Cloudflare 自动构建。项目根目录为 `web`，构建命令为 `npm run build`，输出目录为 `dist`。构建使用 Node.js 22 或 24。官网及内嵌演示与正式 App 分别编译，只有演示使用临时模拟档案。无需在 Cloudflare 设置数据库密钥。

旧项目 `sycare-web` 只负责将已发出的链接和二维码重定向到新官网。仅在更改旧域名跳转规则时，从仓库根目录运行 `npx wrangler@4 pages deploy web/legacy-site --project-name=sycare-web --branch=main`。GitHub Pages 也只提供跳转，使用 `npm run build:mirror`。

## 正式接口

[Cloudflare 转发函数](../web/functions/api/sycare.js)接收同域的 `POST /api/sycare` 并转交 Neon 的 [family 函数](../web/server/family-neon.js)。正式域名的来源检查和会话保持不变。预览域名不会写入正式库。数据库结构见 [family.sql](../web/server/family.sql)。前端发布不会更新函数或数据库。

## 验收

1. 在浏览器打开根地址，检查默认英文及 CN 切换。操作内嵌手机并重置，确认没有请求正式 API。
2. 在电脑检查下载二维码，在手机点安装入口。两者都应到达 `/app/`。登录页不应带有模拟数据，桌面图标应直接打开 App。
3. 检查旧官网与中文链接、旧版桌面图标和激活卡。核对旧卡路径时用虚构的片段 `/#activate=EXAMPLE`，确认进入注册页即可，无需提交。
4. 用隔离的开发库测试建档和保存，勿在公开演示或调研中填写真实姓名、联系方式或医疗资料。
