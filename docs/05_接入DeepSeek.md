# 小安的可选 DeepSeek 问答

日常记录和规则问答可以独立运行。网页用 [ai.js](../web/src/lib/ai.js) 提交 `ask` 请求，Neon 函数通过 [ask.js](../web/server/ask.js) 处理。缺少密钥或请求失败时，网页使用规则回答。

## 配置与检查

本地调试可将 `DEEPSEEK_API_KEY` 和开发库的 `DATABASE_URL` 放在未提交的 `web/.env.local`。线上只将密钥配置为 Neon 项目 SyCare 对应分支的 `sycare` 函数密钥，更新后检查部署状态。不要把密钥放入前端代码、公开配置、截图或 Git 仓库。

在浏览器网络面板查看 `/api/sycare` 的 `ask` 请求。返回非空 `text` 表示收到模型回复，返回 `null` 表示使用规则回答。修改系统提示词后要[重新部署 Neon 函数](06_部署到CloudflarePages.md)。

## 使用边界

启用模型会把提问及相关模拟记录发送给 DeepSeek。公开演示没有登录，启用付费调用前应限制访问和预算。只使用模拟资料。
