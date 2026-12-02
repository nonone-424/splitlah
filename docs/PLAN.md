# SplitLah 团队计划(12月1日–8日 2026)

**这是我们俩共同维护的唯一文件。** 在 GitHub 上打开:
https://github.com/nonone-424/splitlah/blob/main/docs/PLAN.md
两人中的任何一人都可以直接在 `main` 上编辑(GitHub 上的铅笔图标 → Commit changes)。
任务完成并上线后把方框勾成 `[x]`,遇到阻碍写在第 4 节。

**每个任务怎么做(步骤、准确的 ILMUcode 提示语、示意图),共三份手册:**
- 谁做什么、每日安排、交接、每条命令在哪里运行:https://claude.ai/artifact/4kpYuyRXdSwzZqco5mV776 — "SplitLah 任务分工总表"
- 后端步骤 B0–B5(nonone-424):https://claude.ai/artifact/3JLHjtAZLhay62xmniGjhD — "nonone-424 后端操作手册"
- 前端步骤 F0a–F4(Toto):https://claude.ai/artifact/C1iJhuuZWTbqy5w5JwvpRF — "Toto 前端操作手册"

本文件记录*做完了什么*;手册讲*怎么做*。
(旧的单份手册 SeMqVZ2brHBQdD1tDuiiCT 已被上面三份取代。)

负责人:**nonone-424** = 后端 + 部署(分支 `be`)· **TOTO-LIN** = 前端(分支 `fe`)。
线上地址:https://splitlah.a215445.workers.dev · 提交:12月7日晚(截止 12月8日 11:59am，在 hackathon.ilmu.ai 提交：线上地址 + 最长 2 分钟的演示视频 + GitHub 链接和真实用户证明)。
产品代码由 ILMUcode 编写。如果任何代码是用其他工具或手写的,
请在 docs/TOOLS-LOG.md 里加一行记录。

---

## 1. 整体流程

### 每日安排表

| 日期 | nonone-424(后端) | TOTO-LIN(前端) | 一起 |
| --- | --- | --- | --- |
| 12月1日晚 | 地基,B0 | 地基,F0a | — |
| 12月2日 | B1、B2 | F0、F1 | — |
| 12月3日 | B3,合并 + 部署 | F2(切换到线上 API) | 晚上:两部手机试用一个房间 |
| 12月4日 | B4,合并 + 部署 | F3 | **晚上:全部上线** |
| 12月5日 | B5 | F4 | 一起测试;**和朋友吃一顿真实的晚餐** |
| 12月6日 | 修反馈;README | 修反馈;截图 | 拍视频 |
| 12月7日 | 仓库转公开;最终检查;**提交** | 剪辑视频 | 检查提交内容 |
| 12月8日上午 | 缓冲:11:59 前确认已提交 | — | — |

### 两人如何同时工作

1. **docs/API.md 是契约。** 双方从第一天起就按它编码,谁都不用等谁。
2. **前端先用模拟数据。** `web/lib/api.ts` 里每个接口一个函数。模拟模式返回
   API.md 里的精确数据结构。`NEXT_PUBLIC_API_BASE` 用来切换到线上的 Worker。
   CORS 允许 http://localhost:3000,所以 `next dev` 可以直接调线上后端。
3. **后端按前端需要的顺序交付接口**,每次合并后把 `main` 部署上去。
   Toto 每次只把一个接口从模拟切到线上。
4. **契约变更走 GitHub Issue,不走聊天。** 标题格式:`CHANGE <接口编号> | 改什么 | 为什么`。
   nonone-424 在 PR 里改 docs/API.md 并关闭 Issue。双方的 AI 都不编辑对方的文件。
5. **合并:** 从 `be` 或 `fe` 向 `main` 开 PR。nonone-424 合并并部署。
   每天早上:把 `origin main` pull 进自己的分支。
6. **一次部署 = 前端 + 后端。** 从 B3 开始:`npm --prefix web run build`,然后
   `npx wrangler deploy`(仅限 nonone-424,且只能在 `main` 上)。

### 单个任务的流程

```
写一条明确的 ILMUcode 提示语(文件 + 目标)
  -> ILMUcode 在你的分支上写代码 -> 读 diff -> commit + push
  -> 向 main 开 PR -> nonone-424 合并 + 部署 -> 在线上地址检查 -> 在这里勾掉方框
```

---

## 2. nonone-424 计划(后端)

### 地基

- [x] 私有仓库 nonone-424/splitlah,已克隆,`git push` 可用
- [x] wrangler 已登录,可部署到账号 A215445
- [x] Toto 已受邀为 GitHub `a215445-coder`(写权限)。等他接受
- [x] 规格包 + 本计划已推送到 `main`
- [ ] ILMUcode 已登录
- [ ] 从 console.ilmu.ai 拿到 ILMU API key → `npx wrangler secret put ILMU_API_KEY`(自己手动输入;绝不放进聊天、代码或提交里)

### 任务

- [x] **B0(12月1日)Worker 骨架**(`worker/src/index.ts`、`wrangler.toml`、根目录 `package.json`、`.gitignore`),分支 `be`,已部署。
      完成标准:线上地址的 `/api/health` 返回 `{"ok":true}`。
- [x] **B0.5(12月2日,第一件事)** 依据 docs/API.md 写 `shared/types.ts`,立刻合到 `main`,让前端能 import。
- [x] **B1(12月2日)** `worker/src/split.ts` + worker/test 里的 vitest 测试。
      完成标准:SPLIT-RULES.md 里的参考示例(A=1334、B=2030、合计 3364)和所有附加测试全部通过。
- [x] **B2(12月2日)** 接口 1 `POST /api/receipt`,用 ilmu-glm-5.3-flash。错误码按 API.md;密钥绝不出现在任何报错信息里。
      完成标准:一张真实收据照片在线上地址能返回菜品。
- [ ] **B3(12月3日)** Durable Object `Room`;接口 2、4、5、6、7、10;把 `web/out` 作为静态资源托管。
      完成标准:线上地址上,创建房间 → 第二部手机加入 → 勾选菜品,全部可用。
- [ ] **B4(12月4日)** 接口 3(demo)、8(settle)、9(paid)。
      完成标准:"Try a demo table" 一个人也能跑通,结算金额和收据一致。
- [ ] **B5(12月5日)** 安全检查:历史提交无密钥、报错信息安全、接口 1 限流 10次/分钟、房间 7 天后过期。
- [ ] **文档(12月6日–7日)** README(一句话简介、问题、功能、截图、线上链接、运行方法、团队、"Built with ILMUcode"),仓库转公开,提交。

---

## 3. TOTO-LIN 计划(前端)

### 地基

- [ ] 接受 GitHub 邀请(发给了 `a215445-coder`;如果想改用 `TOTO-LIN` 这个账号,告诉 nonone-424)
- [ ] ILMUcode 已登录;已装 Node.js
- [ ] 克隆仓库;从 `main` 建分支 `fe`
- [ ] 把每个 Figma 页面导出为 PNG 放进 `docs/design/`(每个屏幕一个文件,命名清晰)
- 不需要登录 Cloudflare。

### 任务

- [x] **F0a(12月1日)** 从前端视角读 AGENTS.md 和 docs/API.md。需要改动的地方每个开一个 GitHub Issue(标题 `CHANGE <编号> | 改什么 | 为什么`),或者在第 4 节写"无改动"。
- [ ] **F0b(12月2日,上午)** 用 ilmu-glm-5.3-flash 把 docs/design/*.png 转成 docs/design/SPEC.md;在 Figma Dev Mode 里核对数值。
- [ ] **F0(12月2日)** web/ 里的 Next.js 静态导出骨架 + 带模拟模式的 `web/lib/api.ts`。**12月2日晚前合到 `main`**(B3 要构建 web/out)。
- [ ] **F1(12月2日)** 首页、照片压缩(上传前 < 4 MB)、收据核对页并带 "Read by AI - please check" 标注。
- [ ] **F2(12月3日)** 付款人页面、邀请链接 / 二维码、勾选页面;这些接口切换到线上 API。
- [ ] **F3(12月4日)** 结算明细、历史记录、首页的 "Try a demo table"。
- [ ] **F4(12月5日)** 按 375 px 做移动端打磨;和 `docs/design/*.png` 完全一致。
- [ ] **文档(12月6日)** 截图放 `docs/screenshots/`、写 `docs/user-test.md`(朋友的反馈、原话)、剪视频。

---

## 4. 阻碍与记录

| 日期 | 谁 | 阻碍或记录 | 已解决? |
| --- | --- | --- | --- |
| 12月1日 | nonone-424 | 官方 #support 回答:部分代码用其他 AI 工具也可以,但要记录在 docs/TOOLS-LOG.md | — |

---

## 5. 每个任务的完成标准

- 给 ILMUcode 明确的文件和目标,并让它 commit + push。
- 合并前先读 diff。
- 在线上地址检查(或合并前用 `wrangler dev` 验证)。
- 代码、提交、日志、报错信息里没有密钥。测试里用假名字和假金额。
