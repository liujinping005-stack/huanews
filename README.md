# 華洋通信社 HUA WORLD PRESS

部署在 Cloudflare Workers 上的小型新闻站：D1 数据库 + 定时任务 + Workers AI。

## 一、部署（约 20 分钟）

需要：Cloudflare 账号、电脑上装好 [Node.js](https://nodejs.org)（22 以上）。解压后在这个文件夹打开终端：

```bash
npm install
npx wrangler login
npx wrangler d1 create huaworld
```

把命令输出的 `database_id` 填进 `wrangler.jsonc`（替换那串 0；如果它问是否自动写入配置，选否，手动替换）。然后：

```bash
npx wrangler deploy
```

然后设置管理员密码（至少 12 位，不要和别处重复）：

```bash
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put X_BEARER_TOKEN   # 可选，见下文
```

数据表会在第一次访问时自动建立。

- 网站：`https://huaworld-news.你的子域.workers.dev`
- **管理界面：在网址后面加 `/admin`**，输入管理员密码。

## 二、访客怎么用

不需要账号。看新闻直接打开；评论时填个名字就能发。收藏保存在访客自己的浏览器里。
名字可以随便填、也可能重名；只有管理员登录状态下发的评论带「★ 管理」标记。不想要的评论在管理界面删除。

## 三、接上你的 X（@Liuzhongjun2010）

1. 用**这个 X 账号**登录 https://console.x.com ，建一个 App，复制 Bearer Token。
2. 充值少量额度。接口按读取条数收费（约 $0.005/条起），每天转发 10 条左右，估计每月几美元。请在后台设一个消费上限。
3. `npx wrangler secret put X_BEARER_TOKEN`

每小时整点检查一次，只处理转发和引用转发。第一次只取最近几条。

不想付费：管理后台「贴链接生成新闻」，把帖子链接贴进去即可。

## 四、管理界面

- **概览**：篇数、评论数、上次抓取结果，「立即抓取一次」。
- **新闻管理**：编辑、隐藏、删除、置顶。
- **评论管理**：查看并删除评论。
- **贴链接**：贴 X 帖子链接生成四语言草稿。
- **设置**：开关自动抓取和自动上架、换新闻源和股票。
- **写新闻**：写一种语言 → 点「翻译到其他语言」→ 保存。
- **照片**：在写新闻/编辑页选择照片，最多 6 张，第一张作封面。浏览器会自动缩小后上传。AI 抓取的新闻不带照片。

新闻**不会自动删除**。「概览」里可以看已用存储空间，并手动删除最旧的 1 天 / 1 周 / 1 个月（勾了「永久保存」的保留）。

### 自动抓取

每小时抓一轮，每个栏目最多 5 篇没抓过的新内容（设置里可改）。定时任务每 2 分钟跑一次，整点后约 20 分钟内陆续写完。新闻源没有那么多新内容时会少于 5 篇。

Workers AI 每天免费 10,000 Neurons，超出需要 Workers 付费版。

## 五、需要你上线后确认的地方

开发环境连不上外部网站，下面几项只用模拟数据测过：

- **股价**：使用 Yahoo Finance 的非官方接口，可能被限流或改版。显示「暂无数据」就是这个原因。
- **RSS 新闻源**：网址没有逐个实测。在后台看状态，读到 0 条的换掉（有「测试」按钮）。
- **Workers AI 的实际翻译质量**：默认 `@cf/google/gemma-4-26b-a4b-it`。可在 wrangler.jsonc 改 `AI_MODEL`，或设 `ANTHROPIC_API_KEY` 改用 Claude API（另外收费）。
- **X 接口**：需要你的密钥。

## 六、本地预览

复制 `.dev.vars.example` 为 `.dev.vars` 填写后运行 `npm run dev`（需要先 `npx wrangler login`，因为 AI 走云端）。

## 提醒

AI 按来源写摘要并附原文链接。各媒体的 RSS 有自己的使用条款，请保持小范围使用，不要转载全文。
