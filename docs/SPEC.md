# 上岸系统 · SPEC（第一版）

> 给所有参与构建的 agent 读。这是**唯一权威需求文档**，任何实现以本文为准。
> 定位：帮用户 kim 减少内耗、把「想」和「做」分开、逐步上岸的个人系统。
> 三个入口共享同一份数据：**网页后台（全功能总管）**、**手机 App·个人管理**、**手机 App·财务**；提醒统一走飞书。

## 1. 灵魂与铁律（所有界面/交互必须遵守）

1. **首屏零思考**：打开即见「今天要做什么」，不用翻、不用选。
2. **完成有正反馈**：划掉一件事，剩余件数立刻 -1，视觉上「越来越少」。
3. **断档不判死刑**：进度用「本周完成率」或累计完成数，绝不用「连续 N 天」制造失败感。
4. **温和、不责备**：任何文案不指责用户；基调是「做了一件就很棒」。

## 2. 技术栈（已锁定，不要改）

- 前端：HTML + CSS + 原生 JS + **Vue 3**（本地 vendor 拷贝 `vue.global.prod.js`，无构建、不依赖 CDN，离线可用）+ **Chart.js**（本地 vendor 拷贝）做图表。
- 三个前端共用 `shared/`：数据层、主题、通用组件。
- 数据：`shared/db.js` 统一存储接口，v1 用 localStorage（数据量大再上 IndexedDB），接口抽象好，后续切 Supabase 适配器。
- 路由：自写 hash 路由（不引 vue-router）。
- 推送：飞书自定义机器人 webhook（POST JSON）+ GitHub Actions cron。
- 云同步：Supabase（v1 只留 `shared/sync.js` 适配器接口 + localStorage 实现，明日接入真实云库）。

## 3. 目录结构

```
上岸系统/
├── README.md
├── docs/
│   ├── SPEC.md            ← 本文
│   ├── 构建报告.md         （review 阶段生成）
│   └── 明日配置指南.md     （飞书/Supabase/GitHub 步骤）
├── shared/
│   ├── vendor/            ← vue.global.prod.js, chart.js（本地保存）
│   ├── db.js              ← 数据层（唯一读写入口）
│   ├── sync.js            ← 云同步适配器接口 + localStorage 实现
│   ├── notify.js          ← 飞书推送封装
│   ├── theme.css          ← 瑞士国际主义 + 克莱因蓝 主题变量与基础样式
│   ├── ui.js              ← 通用组件（优先级标签/状态标签/进度条/toast/模态框）
│   └── config.js          ← 默认配置（飞书 webhook 空、推送开关、作息时间）
├── web-admin/             ← 网页后台 PWA（10 板块）
├── app-personal/          ← 手机个人管理 PWA
├── app-finance/           ← 手机财务 PWA
└── .github/workflows/
    └── reminder.yml       ← 飞书提醒 cron
```

## 4. 数据模型（shared/db.js 要提供这些实体的 CRUD + 变更订阅）

- id 用「时间戳 + 随机串」；日期一律 `YYYY-MM-DD`；金额用数字存（元，保留 2 位小数）。

| 实体 | 字段 |
|---|---|
| **task 任务** | `id, title, note(备注), goalId(所属目标), dueDate(截止), status(待完成\|进行中\|已完成\|已删除), priority(高\|中\|低), category, parentId(子任务，可空), repeat(重复规则，可空), createdAt, completedAt` |
| **goal 目标** | `id, title, type(大目标\|小目标), parentId(大目标下的小目标), description, startDate, endDate, kpi(量化指标), status, progress(0-100)` |
| **txn 财务流水** | `id, type(收入\|支出), amount, category, date, note, account` |
| **debt 债务** | `id, name, principal(本金), rate(利率), monthlyPayment(月供), startDate, status(未还\|已还清), note` |
| **sleep 作息记录** | `id, date, sleepTime, wakeTime, duration(自动算，分钟), note` |
| **healthWeight 体重** | `id, date, weight` |
| **healthExercise 运动记录** | `id, date, type(走步\|肩颈\|腰\|腹\|其他), bodyPart(部位), duration(分钟), note, done(是否打卡)` |
| **healthWater 喝水** | `id, date, count(杯数)` |
| **journal 日志** | `id, date, doneSummary(自动汇总当天已完成任务), reflection(复盘), content(自由正文)` |
| **knowledge 知识库** | `id, title, sourcePath(本地视频/文件路径), aiSummary(AI 总结), category(自动分类), tags[], createdAt` |
| **notification 消息** | `id, time, type(任务\|财务\|作息\|健康), content, channel(飞书), status(已发\|失败)` |
| **setting 设置** | `{ feishuWebhook:'', push:{task:true, finance:true, sleep:true, health:false}, pushTimes:{daily:'09:00', weekly:'21:00'}, sleepPlan:{wake:'07:30', sleep:'23:00'}, theme:'ink' }` |

## 5. 网页后台详规（web-admin，左侧 10 板块）

整体：左侧固定侧边栏（10 项），右侧主内容区；顶部有「消息」铃铛（未读红点）。

1. **首页**：顶部卡片「30 天目标」：目标名 + 进度条 + 可展开看详情；下方「任务看板」：优先级 高→中→低 排序，顶部 tab 切换「今日 / 本周 / 本月 / 已完成」；任务行显示 标题 + 优先级色点 + 状态 + 截止；点击任务 → 右侧滑出详情面板（任务名 / 备注 / 所属计划 / 截止 / 状态 / 优先级，全部可编辑保存）；右上角「+ 新增任务」按钮（弹窗表单）与「消息」按钮（通知列表）。
2. **任务管理**：全部任务列表 + 筛选（状态/优先级/分类/所属目标）+ 新增/编辑/删除（软删除=状态改「已删除」）+ 子任务拆分。
3. **目标管理**：大目标 → 小目标 → 具体任务 → 子任务 四层树；每层可增删改、设进度；小目标下可挂多个任务；任务可「加入任务管理」。
4. **财务管理**：记一笔（收入/支出 + 金额 + 分类 + 日期 + 备注）；现金流总览（本月收支、结余）；上岸进度（债务清单 CRUD + 里程碑 第一笔收入/月入 1 万/3 万/10 万 进度条；进度由「累计收入 ÷ 目标」算）。
5. **作息管理**：每日作息计划（设定起床/睡觉目标时间，可改）+ 每日作息记录（几点睡/几点起，自动算时长）+ 睡眠时长可视化（Chart.js 折线）。
6. **健康管理**：体重记录 + 趋势；运动（本周运动日历、本月运动次数统计；按部位 肩颈/腰/腹 分类，点开某部位 → 训练内容列表，每条可跳转外链视频如 B 站 + 打卡；其他运动打卡如走步）；喝水打卡。
7. **数据看板**：任务数据（完成率、完成数）、财务数据（收支趋势）、健康数据、作息数据，用 Chart.js 卡片化呈现。
8. **知识库**：视频/知识条目列表（标题 + 分类 + AI 总结 + 标签）；点击跳转本地路径；提供「标题索引」搜索；条目可增删改（AI 分析/自动分类 v1 只留 UI 和字段，逻辑后置）。
9. **日志**：按日期一页；上半自动汇总当天已完成任务，下半复盘（手写）+ 自由正文；支持文字输入（语音走「agent 路线」，App 内先留文字）。
10. **设置**：飞书 webhook 输入框、各板块推送开关（任务/财务/作息/健康）、推送时间（每日/每周）、作息计划时间、主题、数据导出/导入（JSON 备份）。

## 6. 手机 App·个人管理（app-personal，底部 4 Tab）

- **今天**：首屏，只显示当天待办；顶部「今天还剩 N 件」；任务可点划掉（划掉变淡、剩余数 -1）；底部「记一句」输入框（文字）。
- **任务**：全部任务 + 分类 + 优先级 + 新增。
- **记录**：日志（每日完成 + 复盘）+ 作息打卡（记录睡/起）。
- **我的**：目标/上岸进度入口 + 设置入口。
- 竖屏优先、大按钮、底部 Tab 拇指可达、字号不小于 16px。

## 7. 手机 App·财务（app-finance，底部 3-4 Tab）

- **记账**：记一笔（收入/支出 + 金额 + 分类 + 备注）。
- **现金流**：本月收入/支出/结余 大字报。
- **上岸**：债务清单 + 里程碑进度条（第一笔 / 1 万 / 3 万 / 10 万）。
- （可加「我的」放设置/备份。）

## 8. 视觉风格（严格遵循）

- 瑞士国际主义：强网格、无衬线、大量留白、克制色彩。
- 主色 克莱因蓝 `#002FA7`；背景近白 `#FAFAF7`；文字近黑 `#111318`；高亮 柠檬绿 `#C6F36A` / 安全橙 `#FF6B35`（用于数字、里程碑）。
- 参考成品观感：`/Users/kim/课程知识地图/个人重建2026/行动手册.html`（打开抄它的配色与版式）。
- 手机端与电脑端视觉语言一致，但布局不同（手机竖屏精简，电脑侧边栏 + 卡片驾驶舱）。

## 9. 推送与云同步

- 推送：`shared/notify.js` 统一封装，`POST https://open.feishu.cn/open-apis/bot/v2/hook/{token}`，body `{"msg_type":"text","content":{"text":"..."}}`；webhook 从设置读，空则跳过。
- cron：`.github/workflows/reminder.yml`，schedule 每天 09:00、周日 21:00（Asia/Shanghai），curl 到 webhook，URL 放 GitHub Secrets。
- 云同步：`shared/sync.js` 暴露 `push/pull` 接口；v1 实现为 localStorage no-op，明日接 Supabase。

## 10. 验收标准

- 三个入口本地静态服务器打开无 JS 报错、核心流程走通（新增任务 → 看板出现 → 点开详情编辑；记一笔 → 现金流更新；记日志；记作息）。
- 三个入口均可「添加到主屏幕」+ 离线重开数据不丢（service worker 缓存静态资源 + localStorage 存数据）。
- 视觉符合第 8 节。

## 11. 构建顺序（agent 依此推进）

1. scaffold（目录 + shared 数据层 + vendor + 骨架）
2. web-admin（10 板块，核心全功能）
3. app-personal + app-finance（并行）
4. push + sync（notify + cron + supabase 存根）
5. review（自测 + 构建报告 + 明日配置指南核对）
