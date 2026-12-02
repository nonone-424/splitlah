# SplitLah 团队计划(12月1日–8日 2026)

**这是我们俩共同维护的唯一文件。** 在 GitHub 上打开:
https://github.com/nonone-424/splitlah/blob/main/docs/PLAN.md
两人中的任何一人都可以直接在 `main` 上编辑(GitHub 上的铅笔图标 → Commit changes)。
任务完成并上线后把方框勾成 `[x]`,遇到阻碍写在第 4 节。

负责人:**nonone-424** = 后端 + 部署(分支 `backend`)· **a215445-coder** = 前端(分支 `frontend`)。
线上地址:https://splitlah.a215445.workers.dev · 提交:12月7日晚(截止 12月8日 11:59am,在 hackathon.ilmu.ai 提交:线上地址 + 最长 2 分钟的演示视频 + GitHub 链接和真实用户证明)。
产品代码由 ILMUcode 编写。如果任何代码是用其他工具或手写的,
请在 docs/TOOLS-LOG.md 里加一行记录。

---

## 1. 方案与现状

**方案调整(12月2日,两人商定):** 原计划用 ILMUcode 从零重建整个应用;
考虑到时间,改为把我们在 ILMUcode 里已经完成的第一版应用整体搬进本仓库,
然后按比赛需要继续打磨。所有功能以第一版为准。

**应用功能(已全部上线):**
- 拍照/上传收据 → AI 读出菜品、服务费、SST(界面标注 "Read by AI - please check")
- 建房间 → 邀请链接 / 二维码 / WhatsApp 分享 → 朋友认领自己吃的菜(共享平分)
- 服务费和 SST 按消费比例分摊,金额全部整数 sen,结算时总额强制平衡
- 付款人页支持收款二维码;朋友可以扫码或点链接加入
- 结算后朋友标记 "I have paid",历史记录保存在本机(可搜索、按状态筛选)
- 评委可以自己走完全流程(一个人建房间→认领→结算)

**技术:** Next.js(App Router)静态导出 + Cloudflare Worker(房间 Durable Object,SQLite)+
ILMU API(ilmu-glm-5.3-flash 读收据,key 只存 Worker secret)+ Capacitor iOS 壳。
安全:全站安全响应头(CSP 等)、房间码白名单、三层鉴权、金额服务端计算、限流。

## 2. 任务清单

### 后端(nonone-424,分支 backend)

- [x] Worker 骨架与 Durable Object 房间(建房、加入、认领、结算、已付)
- [x] 收据识别接口(限流 12 次/分每 IP,6MB 上限,MIME 白名单;密钥不出现在任何报错里)
- [x] 金额计算与结算平衡校验(整数 sen,总和必须等于收据总额)
- [x] 部署 splitlah Worker,配置 ILMU_API_KEY,线上验证识别通过
- [ ] 比赛期间保持线上可用至评审结束(12/14);进决赛则维持到决赛日

### 前端(a215445-coder,分支 frontend)

- [x] 全部页面(首页、拍照/上传/手动、付款人、邀请、认菜、结算、历史)按设计稿完成
- [x] 上传前浏览器压缩(长边 1600px,JPEG 0.8,超限降 0.6)
- [x] "Read by AI - please check" 标注 + AI 结果人工核对页
- [x] 移动端(375px)对照设计稿打磨
- [x] 设计稿截图存 docs/design/;手机截图存 docs/screenshots/
- [ ] docs/user-test.md:朋友真实聚餐试用记录(朋友只写名字、原话反馈、我们改了什么)
- [ ] 演示视频(≤2分钟):真实聚餐使用全过程,12/6 拍、12/7 剪

### 一起

- [x] 首页对齐设计稿(含原版插画)
- [x] 全流程线上验证(建房间→认领→结算→付款)
- [ ] 12/5 朋友真实聚餐试用
- [ ] 12/7 晚提交(hackathon.ilmu.ai)

## 3. 规则

1. 只改自己拥有的文件;需要改对方的文件先商量。
2. 合并走 GitHub Pull Request,只从 main 部署;部署后在微信说 "deployed"。
3. API key、token、密码不进聊天、代码、commit、截图。测试和演示用假名字、假金额。
4. 用 ILMUcode 以外的工具改了代码,当场在 docs/TOOLS-LOG.md 记一行。
5. 界面不用 ILMU / YTL 名字和 logo;README 可以写 "Built with ILMUcode"。

## 4. 阻碍与记录

| 日期 | 谁 | 阻碍或记录 | 已解决? |
| --- | --- | --- | --- |
| 12月1日 | nonone-424 | 官方 #support:部分代码用其他 AI 工具也可以,要记录在 docs/TOOLS-LOG.md | — |

## 5. 提交前检查清单(12/7 晚)

- [ ] 线上地址可用(手机 + 桌面各开一遍)
- [ ] GitHub main 历史干净、可访问
- [ ] ≤2 分钟演示视频(展示真实使用)
- [ ] docs/user-test.md 完成 + 朋友同意(录屏/截图/声明)
- [ ] 代码里无硬编码密钥;截图用假名字
- [ ] 提交表单内容用英文或马来文
