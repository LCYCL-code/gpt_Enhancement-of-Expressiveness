# 金字塔表达训练 MVP

一个可直接运行的 MVP，用于帮助用户通过“阅读 + 语音总结 + AI 对照”提升沟通与总结能力。

## 已实现功能

- 内容方向选择（科技/财经/体育等）
- 每日推荐内容（文章/简讯）
- 语音输入总结（浏览器 Web Speech API）
- 三组结果对照：
  - 原始语音输入
  - AI 优化后表达（优先调用真实 LLM，失败时使用规则回退）
  - AI 直接总结全文（优先调用真实 LLM，失败时使用规则回退）
- 收藏内容（本地持久化）
- RSS 链接管理（可一次粘贴多条）
- 通过服务端接口解析 RSS 并拉取一条作为今日内容

> 每日推送功能**暂不实现**，先保留。

## 为什么之前预览会报 Not Found

之前是纯静态页面，某些预览环境默认访问的是后端路由或需要固定启动命令，导致返回 `Not Found`。

现在提供 Node 服务端统一启动：
- 静态页面由 Node 服务端托管
- `/api/rss/preview` 和 `/api/ai/summarize` 由同一个服务提供

## 本地运行

1) 安装依赖

```bash
npm install
```

2) 配置环境变量（用于真实 AI）

```bash
cp .env.example .env
```

编辑 `.env`：

```env
PORT=8000
LLM_API_KEY=你的key
LLM_MODEL=gpt-4o-mini
LLM_BASE_URL=https://api.openai.com/v1
```

3) 启动

```bash
npm start
```

4) 打开

```text
http://localhost:8000
```

## 你怎么给我 RSS

你可以直接把 RSS 用以下任一方式给我：
- 一行一个 URL
- 用逗号分隔
- 用分号分隔

在页面「内容方向选择」区域粘贴后点“添加 RSS”即可。

## 你怎么给我 API Key

不要把 key 写进前端代码。
推荐方式：
1. 你本地新建 `.env`
2. 填写 `LLM_API_KEY=...`
3. 重启 `npm start`

这样 key 只在服务端使用，不会暴露在浏览器里。
