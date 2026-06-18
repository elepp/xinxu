# 心绪 · 情绪卡片 — 框架架构文档

> 技术框架设计文档，基于纯前端 SPA 架构。

---

## 一、整体架构

```
┌───────────────────────────────────────────┐
│                 index.html                  │
│  ┌─────────┐  ┌─────────┐  ┌──────────┐   │
│  │emotion  │→│card    │→│share    │   │
│  │select   │  │preview │  │actions  │   │
│  │  view   │  │  view  │  │  view   │   │
│  └─────────┘  └─────────┘  └──────────┘   │
│         │          │              │        │
│         ▼          ▼              ▼        │
│  ┌─────────────────────────────────────┐   │
│  │           App State Machine          │   │
│  │  SELECTING → GENERATING → PREVIEWING │   │
│  └─────────────────────────────────────┘   │
│         │          │              │        │
│         ▼          ▼              ▼        │
│  ┌─────────┐  ┌─────────┐  ┌──────────┐   │
│  │  ai.js  │  │ card.js │  │ share.js │   │
│  │DeepSeek │  │html2can-│  │ WebShare │   │
│  │  API    │  │  vas    │  │ Download │   │
│  └─────────┘  └─────────┘  └──────────┘   │
└───────────────────────────────────────────┘
```

### 架构原则

1. **单页应用（SPA）** — 三个视图通过 JS 控制显示/隐藏，无路由跳转
2. **状态驱动** — 视图由 appState 变量控制，不是 DOM 操作
3. **模块分离** — 每个 JS 文件负责一个独立领域，通过全局命名空间 `Xinxu` 通信
4. **渐进增强** — 基础功能（选情绪+看卡片）不依赖网络，AI 生成和分享是增强层

---

## 二、数据流

```
用户点击情绪
    │
    ▼
app.js: setEmotion(emotion)
    │  appState = GENERATING
    │  显示加载态
    │
    ├──────────────────────────────────────┐
    │                                       │
    ▼                                       ▼
ai.js: generateCopy(emotion)          card.js: buildPreviewCard(emotion, copy)
    │  call DeepSeek API                    │  用预设文案构建临时卡片
    │  超时 2.5s → fallback                │  html2canvas 渲染
    │  重试最多 2 次                       │
    │                                       │
    └──────────────┬───────────────────────┘
                   │
                   ▼
         appState = PREVIEWING
         显示最终卡片
         显示「换一张」「保存」「分享」按钮
                   │
                   ├── 换一张 → ai.js 再次请求（最多 3 次）
                   │            第 3 次后走预置模板
                   │
                   ├── 保存 → share.js: downloadCard()
                   │            canvas.toBlob → PNG
                   │
                   └── 分享 → share.js: shareCard()
                              移动端: navigator.share
                              PC端: 复制到剪贴板
```

---

## 三、状态机

```
                    ┌──────────┐
                    │SELECTING │  ← 页面初始状态
                    └────┬─────┘
                         │ 用户点击情绪
                         ▼
                    ┌──────────┐
                    │GENERATING│  ← AI 请求中 / 渲染中
                    └────┬─────┘
                         │ 生成完成
                         ▼
                    ┌──────────┐
                    │PREVIEWING│  ← 展示卡片 + 操作按钮
                    └────┬─────┘
                         │
                    ┌────┴─────┐
                    │          │
                    ▼          ▼
              换一张      保存/分享
           (最多3次)     (维持PREVIEWING)
                    │
                    ▼
             第3次后走兜底模板
```

状态变量 `appState` 定义：

```js
const STATE = {
  SELECTING: 'selecting',   // 情绪选择页
  GENERATING: 'generating', // 加载中（AI 请求 + 渲染）
  PREVIEWING: 'previewing', // 卡片预览 + 操作按钮
}
```

---

## 四、模块职责

### app.js — 主控模块

- 应用状态管理（`STATE` 常量 + `appState` 变量）
- 视图切换（显示/隐藏三个 view 容器）
- 情绪点击事件绑定
- 「换一张」按钮逻辑（计数 + 降级）
- 事件总线（自定义事件，供子模块触发）

### ai.js — AI 文案生成

- DeepSeek API 封装（POST 请求、API Key 管理）
- Prompt 构建（按 PRD 第 5 节）
- 超时控制（2.5s 超时 → fallback）
- 重试逻辑（最多 2 次）
- 预置文案模板（每个情绪 5-8 条，共 30-48 条）
- 缓存机制（同情绪 24h 缓存，localStorage）
- 导出函数：`generateCopy(emotion) → Promise<string>`

### card.js — 卡片渲染

- 卡片 DOM 构造（按 PRD 构图模板）
- html2canvas 封装（配置 1080×1080, 96dpi, sRGB）
- 水印添加（右下角「xinxu.app」，60% 半透明白）
- 换一张时重新渲染
- 导出函数：`renderCard(emotion, copy) → Promise<canvas>`

### share.js — 保存 & 分享

- 下载 PNG（`canvas.toBlob` + `<a>` download）
- 移动端分享（`navigator.share` 检测 + 调用）
- PC 端复制（`navigator.clipboard.write`）
- 降级处理（不支持时提示长按保存）
- 导出函数：`downloadCard(canvas)`, `shareCard(canvas)`

---

## 五、视图定义

### View 1: 情绪选择

```html
<section id="view-select">
  <h1>此刻心情怎么样？</h1>
  <div class="emotion-grid">
    <button class="emotion-btn" data-emotion="开心">😊 开心</button>
    <button class="emotion-btn" data-emotion="激动">😆 激动</button>
    <button class="emotion-btn" data-emotion="难过">😢 难过</button>
    <button class="emotion-btn" data-emotion="烦躁">😤 烦躁</button>
    <button class="emotion-btn" data-emotion="emo">🫠 emo</button>
    <button class="emotion-btn" data-emotion="看球">🔥 看球</button>
  </div>
</section>
```

### View 2: 卡片预览

```html
<section id="view-card">
  <div id="card-container"><!-- 卡片 DOM 渲染于此 --></div>
  <div class="card-actions">
    <button id="btn-retry">换一张 (<span id="retry-count">0</span>/3)</button>
    <button id="btn-save">保存到相册</button>
    <button id="btn-share">分享到朋友圈</button>
  </div>
</section>
```

### View 3: 加载态（GENERATING 时临时显示）

```html
<section id="view-loading">
  <div class="spinner"></div>
  <p>正在生成你的情绪卡片...</p>
</section>
```

---

## 六、设计系统

| Token | 值 | 用途 |
|-------|-----|------|
| `--color-bg` | `#0d0d0d` | 页面背景（深色） |
| `--color-card-bg` | `#1a1a1a` | 卡片背景 |
| `--color-text` | `#ffffff` | 主文本色 |
| `--color-accent` | 按情绪动态变化 | 情绪高亮色 |
| `--font-main` | `'Noto Sans SC', sans-serif` | 正文字体 |
| `--radius-btn` | `12px` | 按钮圆角 |
| `--spacing-unit` | `8px` | 基础间距单位 |

### 响应式断点

| 断点 | 目标 |
|------|------|
| ≤ 480px | 手机竖屏（主场景） |
| 481-768px | 平板/手机横屏 |
| > 768px | 桌面（不阻塞，不做专门优化） |

---

## 七、AI Prompt（PRD 第 5 节）

```
你是一个卡片文案生成器。用户选择了情绪：「{emotion}」。
请生成一句简短有质感的文案，配合这个情绪。
要求：
- 字数控制在15字以内
- 风格：简洁、有诗意、不矫情
- 不要用第一人称"我"
- 不要用感叹号
- 直接输出文案，不要任何解释
```

### 预置文案模板（兜底用）

每个情绪预写 5-8 条，示例：

```
开心:
  "今天的好消息比预想的多"
  "生活偶尔会站在你这边"
  "阳光正好落在该落的地方"

emo:
  "有些情绪没有名字"
  "耳机里的歌比今天更懂我"
  "世界在转，我在原地"
```

---

## 八、部署配置

### Cloudflare Pages

- 构建命令：无（纯静态）
- 输出目录：`/`（项目根目录）
- 域名：`xinxu.app`

### CNAME

```
xinxu.app
```

### _redirects

```
# 根路径
/   /index.html   200
```

---

## 九、卡片设计规范（PRD 第 4 节）

- 尺寸：1080 × 1080 像素（正方形）
- 格式：PNG，96dpi，sRGB
- 深色底 + 高饱和情绪色，每张不超过 3 种颜色
- 字体：Noto Sans SC
- 水印：右下角「xinxu.app」，半透明白 60%，距下边 ≥ 20px

### 构图模板

```
┌────────────────────────────┐
│                            │
│                            │
│        🎉                  │
│                            │
│        开心                │ ← 情绪关键词，大字居中
│                            │
│  今天的好消息比预想的多    │ ← AI 文案，15字内
│                            │
│                            │
│  2026.06.18    心绪         │ ← 日期 + 品牌
│                            │
└────────────────────────────┘
```

---

## 十、情绪配色方案

| 情绪 | 主色 | 色值 |
|------|------|------|
| 开心 | 暖黄 | `#FFD93D` |
| 激动 | 亮橙 | `#FF6B35` |
| 难过 | 雾蓝 | `#6C8EB2` |
| 烦躁 | 灰紫 | `#8B7EAA` |
| emo | 深紫 | `#6C5CE7` |
| 看球 | 活力红 | `#E74C3C` |
| 世界杯·赢了 | 金 | `#FFD54F` |
| 世界杯·爆冷 | 暗红 | `#C62828` |
| 世界杯·绝杀 | 亮红 | `#FF1744` |
| 世界杯·裁判 | 灰 | `#757575` |
| 世界杯·熬夜值了 | 暖橙 | `#FF8A65` |
| 世界杯·心跳加速 | 粉红 | `#F48FB1` |
