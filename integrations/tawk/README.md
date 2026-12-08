# WordPress → tawk 免费知识库同步

## 换电脑是否需要重新启动

不需要。现有同步运行在 WordPress 网站服务器与 tawk 云端，与电脑开关机、网络、Codex、浏览器登录及本地仓库无关。换电脑后，原网站和原 tawk 账号继续运行即可。克隆仓库是取回维护代码与恢复资料，不是启动同步。

本目录的 `sync-config.json` 是已配置流程的恢复参考，**不是 tawk 原生导入文件，也不会自动创建云端资源**。仓库不包含登录凭据、API key、GitHub Secrets、WordPress 数据库或业务正文快照。记录的账号、文章及工作流 ID 仅用于定位现有资源；换账号或重建资源后必须更新 ID。

## 运行链路与代码

1. 在 WordPress 发布、修改、删除或下线内容，WordPress 仍是业务内容与媒体的唯一权威来源。
2. tawk 的 `WordPress 官网资料刷新（免费）` 每 15 分钟 GET `/wp-json/luxureat/v1/knowledge-refresh`。
3. 已部署的 [knowledge-feed.php](../../theme/knowledge-feed.php) 重新读取当前公开内容及公开商品/展会字段，生成网站根目录下 `.well-known/luxureat-knowledge/` 的 32 个 HTML 分片、`availability.txt` 与 `manifest.json`。编辑器保存只标记变化，不执行昂贵导出。草稿、私密、密码保护及停用页面不作为当前公开来源。
4. 32 个 tawk 分片工作流在刷新后第 2–5 分钟分批读取静态分片，以 **Update Knowledge Base article** 更新固定文章。短摘要工作流独立更新一篇供货状态文章。禁止改成定时 Create，否则会不断产生重复文章。
5. AI Agent 启用对应 Help Center 的 `Uncategorized` 来源，tawk 完成索引后使用更新内容。供货状态摘要直接读取 WordPress 新品页的公开 hero subtitle，不在代码或提示词写死当前产品名单。

当前共 34 个工作流，时区 `Europe/Rome`。完整调度、HTTP 输出绑定、截断条件、文章映射见 [sync-config.json](sync-config.json)。工作流不包含 AI 步骤；2026-12-08 现场定时运行显示 0 tokens，未启用付费升级。免费 AI 对话额度、供应商计划及 Workflows Beta 的未来变化仍由 tawk 决定，0 workflow tokens 不等于无限 AI 对话。

## 新电脑维护

```sh
git clone https://github.com/errpenk/luxureat-website-source.git
cd luxureat-website-source
npm run check
```

检查需要 Git、Node.js 22、PHP（含 DOM 扩展）、Python 3 和 `zip`；没有 npm 依赖需要安装。`npm run check` 仅构建和检查主题，**不会启动同步、部署网站或创建 tawk 工作流**。

维护时登录原 GitHub、WordPress 和 tawk 账号即可。现有 GitHub `main` 的主题代码变更通过仓库发布流程送到 `errpenk/luxureat-wordpress-theme`，再由既有 WordPress 部署连接安装。GitHub 部署密钥保存在仓库 Secrets 中，不依赖旧电脑；不要把密钥复制到此仓库。WordPress 业务内容更新不需要提交 Git 或重新构建主题。

## 仅在服务器或云端配置丢失时恢复

1. 先恢复原 WordPress 数据库、媒体和访问设置，再部署包含 `theme/knowledge-feed.php` 的当前主题。克隆仓库不能恢复 WordPress 业务数据。确认网站根目录可写；不要修改 WAF、登录保护或证书验证来强行恢复抓取。
2. 在 tawk 原中国站 property 核对 `sync-config.json` 中的 34 个任务；已有任务继续使用，避免重复创建。若确实丢失，在 Workflows 中按参考配置重建，先保持停用。
3. 在原 Help Center 的 primary site 中恢复或建立 32 篇同名分片文章和一篇短摘要文章，设为 Public / Published / Uncategorized。新建后的 ID 与记录不同，应重新绑定；不要把新任务指向另一站 property、agent 或文章。
4. 按 `mirrorSteps` 建立 HTTP → Condition → Update Knowledge Base article。若重建后 HTTP 节点 ID 不同，必须通过 UI 的运行数据选择器重新绑定 body 与 bodyTruncated，不能照抄旧节点 ID。截断条件使用 Any：bodyTruncated 不存在，或为 false；Else 结束。HTTP 失败不能继续写入文章。
5. 保留未填写的可选标题、摘要和状态字段，避免意外改名或下线。短摘要任务使用自己的 source、articleId 和 body。确认每个源分片只对应自己的固定文章。
6. 手动运行刷新任务确认 `ready: true`，再运行分片及摘要更新任务，确认目标文章和正文正确。启用 Agent 的 Knowledge Base 来源及相应类别，并采用 [agent-sync-policy.md](agent-sync-policy.md) 的来源优先规则；保留该 Agent 其他已授权规则。停用固定日期快照、旧手工 FAQ 和旧 Website 结果，防止重新引入旧业务事实。
7. 核对后启用调度，观察真正的 Schedule 运行成功，再用 Test Agent 核对 WordPress 当前记录和来源链接。若重建了账号或部署连接，须在对应服务重新配置权限及 Secrets；克隆代码不能复制权限。

## 验证与故障定位

- 访问刷新接口：HTTP 200 且 `ready: true`；随后读取 `manifest.json`，确认 `ready: true`、`parts: 32`。接口会重建派生文件，因此只在检查或恢复时额外调用，避免高频并发请求。
- 抽查分片包含 `SOURCE_URL:`，完整文件带 `luxureat-knowledge-complete` 标记，所有分片版本一致。tawk 编辑器会清理 HTML 注释，不能据编辑器缺少注释判断正文被截断。
- tawk Runs 应显示 Schedule / Succeeded，并且最后一步为 Update Knowledge Base article。Test Agent 的 Data Sources 应引用当前 KB Article。手动运行成功不能替代定时执行核验。
- WordPress 修改后通常最多等待下一次 15 分钟刷新，再加 2–5 分钟分片写入及 tawk 索引时间；旧对话也可能保留上下文，验证时 Reset conversation。
- 刷新失败：检查 WordPress 管理后台同步错误提示、服务器写权限和 `manifest.json`。容量超限会发布不可用提示，不会静默截断；写入失败或网站不可达时，已写入的 tawk 文章可能暂时保留旧版本，应暂停据其确认当前事实，修复后重新刷新并核验。不要恢复旧静态业务数据兜底。
- 当前 32 个分片每片预算 45,000 bytes（完成注释之前），用于规避现场观察到的 tawk 49,152 bytes HTTP 截断。内容增长超限时，需要同时扩充分片数、tawk 固定文章、对应工作流和本配置，并运行 [verify_knowledge_feed.php](../../qa/verify_knowledge_feed.php) 及全量 `npm run check`。
- 图片/PDF 的历史 OCR 参考不在此自动同步链路中，不能覆盖当前 WordPress 业务事实。模型回答仍需抽查，特别是供货状态、价格、联系方式和原始链接。

本次恢复资料只记录集成设置，不上传派生 HTML、知识正文或账号凭据，不改变现有 WordPress 内容与云端调度。
