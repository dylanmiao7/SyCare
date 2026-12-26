# SyCare 部署与验收

[正式演示站](https://sycare.pages.dev) 使用 Cloudflare Pages。React 只向同域的 `/api/sycare` 发送 JSON，Cloudflare [转发函数](../web/functions/api/sycare.js) 把请求交给 Neon [sycare 函数](../web/server/neon.js)。数据库连接由 Neon 在运行时提供。

## 更新前端

Cloudflare Pages 项目 `sycare` 已关联仓库。生产分支是 `main`，根目录为 `web`，构建命令为 `npm run build`，输出目录为 `dist`。网站路径用 `BASE_PATH=/`，Node.js 可用 22 或 24。无需配置数据库连接或 Supabase 变量。

推送到 `main` 后查看 Cloudflare Pages 构建状态。仅正式域名能向共享库发送请求，预览域名不会写入正式库。更换域名时同步更新转发函数和 Neon 函数里的来源检查，再分别部署。GitHub Pages 保持静态演示模式。

## 更新后端

Neon 项目为 `SyCare`，分支为 `main`，数据库为 `neondb`。首次初始化其他开发库时，在 `web/.env.local` 设置开发库的 `DATABASE_URL`，进入 `web` 运行 `npm ci` 和 `npm run db:import`。脚本从三个 CSV 导入模拟资料，遇到已有主键会跳过。现有演示库无需重新导入。

更新 `web/server/` 中的接口代码后，先运行 `npm test`。确认 Neon CLI 已登录并指向 SyCare 的目标分支，在 `web` 下单独部署函数。

```sh
neon functions deploy sycare --src server/neon.js
```

发布前端不会自动更新 Neon 函数。新建 Neon 项目时需要把新函数的调用网址同步到转发函数。数据库结构见 [schema.sql](../web/server/schema.sql)。

## 验收

1. 打开正式站，检查长辈列表，切换档案后确认记录随之变化。
2. 在浏览器网络面板确认 `POST /api/sycare` 返回 200 和 JSON。返回 HTML 时检查 Pages 根目录和 `functions/` 是否一起发布。返回 403 时检查网址是否为正式域名。
3. 用模拟档案填写记录，刷新后确认仍可读取。照片原图、用药打卡和照护设置仍只存在当前浏览器。

公开课堂演示没有登录，来源检查不能验证用户身份。请勿填写真实姓名、联系方式或医疗资料。
