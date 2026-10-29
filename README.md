# 新闻总结流水线

每日 AI 新闻总结流水线：采集新闻 → AI 分类与摘要 → 生成 HTML 简报 → 邮件 / 微信推送。

## 目录结构

```
.
├── 2026/04月/                   # 历史生成的 HTML 简报
├── scripts/
│   ├── generate-news.js         # 抓取新闻 + AI 分析，输出结构化 JSON
│   ├── generate-html.js         # 将 JSON 渲染为 HTML 简报
│   ├── send-news.js             # 推送最新 HTML（邮件 + 微信）
│   ├── send-html-file.js        # 推送指定 HTML 文件（邮件）
│   └── news-config.example.json # 配置示例（复制为 news-config.json 使用）
├── 一键生成新闻总结.bat         # 一键：生成 + 推送
├── 推送已有新闻.bat             # 推送已生成的最新 HTML
└── .gitignore
```

## 快速开始

1. 复制配置：`copy scripts\news-config.example.json scripts\news-config.json`
2. 编辑 `scripts/news-config.json`，填入 API Key（`ai.apiKey`，或设置环境变量 `DEEPSEEK_API_KEY`）与收件邮箱（`email.recipient`）
3. 双击 `一键生成新闻总结.bat`

## 配置说明

`scripts/news-config.json` 由示例文件复制而来，包含：

- `ai`：AI API（默认 DeepSeek，兼容 OpenAI 格式，如豆包、通义、Kimi）
- `news`：抓取的平台（baidu、zhihu、douyin 等）与每平台条数
- `output`：HTML 与数据 JSON 的输出目录（相对仓库根目录）
- `email`：邮件推送开关与收件人
- `wechat`：微信推送开关与联系人

## 脚本职责

- `generate-news.js`：从 orz.ai 抓取新闻 → 调用 AI 分类 + 摘要 → 保存 JSON 数据
- `generate-html.js`：读取 JSON，渲染 HTML 简报
- `send-news.js`：查找最新 HTML，推送到邮件和微信
- `send-html-file.js`：`node send-html-file.js <html路径> <收件人> <主题> <send.js路径>`

## 依赖

- Node.js
- 邮件推送：QQ 邮箱 `send.js` + 环境变量 `QQ_EMAIL_ACCOUNT` / `QQ_EMAIL_AUTH_CODE`
- 微信推送：`send_wechat_file.py`（基于 pyautogui，需微信已登录）
