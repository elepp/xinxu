/**
 * 心绪 · 情绪卡片 — 卡片渲染模块
 *
 * 职责：
 * 1. 卡片 DOM 构造（按 PRD 构图模板）
 * 2. html2canvas 封装（配置 1080×1080, 96dpi）
 * 3. 水印添加
 * 4. 换一张时重新渲染
 */

const XinxuCard = (function () {
  'use strict';

  // ---- 情绪配色方案（强对比度，确保渲染后可见） ----
  const EMOTION_COLORS = {
    '开心': {
      bg1: '#FFD93D', bg2: '#F7C948', bg3: '#E8B708',
      text: '#1a1a1a', copyColor: '#2d2d2d',
      emoji: '😊',
      // 装饰用的半透明大 emoji 颜色
      decoColor: 'rgba(255, 217, 61, 0.15)',
    },
    '激动': {
      bg1: '#FF6B35', bg2: '#E85D26', bg3: '#CC4E1A',
      text: '#ffffff', copyColor: 'rgba(255,255,255,0.85)',
      emoji: '😆',
      decoColor: 'rgba(255, 107, 53, 0.15)',
    },
    '难过': {
      bg1: '#6C8EB2', bg2: '#5A7A9E', bg3: '#4A6A8E',
      text: '#ffffff', copyColor: 'rgba(255,255,255,0.85)',
      emoji: '😢',
      decoColor: 'rgba(108, 142, 178, 0.15)',
    },
    '烦躁': {
      bg1: '#8B7EAA', bg2: '#7A6D9A', bg3: '#6A5D8A',
      text: '#ffffff', copyColor: 'rgba(255,255,255,0.85)',
      emoji: '😤',
      decoColor: 'rgba(139, 126, 170, 0.15)',
    },
    'emo': {
      bg1: '#6C5CE7', bg2: '#5B4BD6', bg3: '#4A3BC5',
      text: '#ffffff', copyColor: 'rgba(255,255,255,0.85)',
      emoji: '🫠',
      decoColor: 'rgba(108, 92, 231, 0.15)',
    },
    '看球': {
      bg1: '#E74C3C', bg2: '#D63C2C', bg3: '#C52C1C',
      text: '#ffffff', copyColor: 'rgba(255,255,255,0.85)',
      emoji: '🔥',
      decoColor: 'rgba(231, 76, 60, 0.15)',
    },
  };

  const DEFAULT_COLOR = {
    bg1: '#2d2d2d', bg2: '#1a1a1a', bg3: '#0d0d0d',
    text: '#ffffff', copyColor: 'rgba(255,255,255,0.8)',
    emoji: '😊',
    decoColor: 'rgba(255,255,255,0.08)',
  };

  // ---- 日期格式化 ----
  function formatDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}.${m}.${day}`;
  }

  // ---- HTML 转义 ----
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ---- 卡片 DOM 构建 ----
  function buildCardDOM(emotion, copy) {
    const config = EMOTION_COLORS[emotion] || DEFAULT_COLOR;
    const today = formatDate(new Date());

    const card = document.createElement('div');
    card.className = 'xinxu-card';

    // 多层背景：底部深色 + 中间渐变 + 装饰大 emoji
    card.style.background = `
      radial-gradient(circle at 50% 40%, ${config.bg1}44, transparent 60%),
      linear-gradient(160deg, ${config.bg2} 0%, ${config.bg3} 50%, #0d0d0d 100%)
    `;
    card.style.color = config.text;

    card.innerHTML = `
      <!-- 装饰层：超大半透明 emoji 作为背景纹理 -->
      <div class="xinxu-card-deco">${config.emoji}</div>

      <!-- 内容层 -->
      <div class="xinxu-card-body">
        <div class="xinxu-card-emoji">${config.emoji}</div>
        <div class="xinxu-card-emotion">${escapeHtml(emotion)}</div>
        <div class="xinxu-card-divider"></div>
        <div class="xinxu-card-copy" style="color: ${config.copyColor}">${escapeHtml(copy)}</div>
      </div>

      <!-- 底部信息 -->
      <div class="xinxu-card-footer">
        <span class="xinxu-card-date">${today}</span>
        <span class="xinxu-card-watermark">心绪 · xinxu.cyou</span>
      </div>
    `;

    return card;
  }

  // ---- html2canvas 渲染 ----
  async function renderToCanvas(cardDOM) {
    if (typeof html2canvas === 'undefined') {
      console.warn('[XinxuCard] html2canvas not loaded');
      return null;
    }

    try {
      const canvas = await html2canvas(cardDOM, {
        width: 1080,
        height: 1080,
        scale: 2, // 2x 渲染，清晰度翻倍
        useCORS: true,
        backgroundColor: null,
        logging: false,
        // 允许跨域图片
        allowTaint: true,
      });
      return canvas;
    } catch (err) {
      console.error('[XinxuCard] html2canvas failed:', err);
      return null;
    }
  }

  // ---- 公共 API ----
  async function render({ emotion, copy }) {
    const previewEl = document.getElementById('cardPreview');
    if (!previewEl) {
      console.error('[XinxuCard] #cardPreview not found');
      return null;
    }

    // 清空预览区
    previewEl.innerHTML = '';

    // 构建卡片 DOM（用于 html2canvas 截取）
    const cardDOM = buildCardDOM(emotion, copy);

    // 创建一个临时容器，设置固定尺寸供 html2canvas 使用
    const wrapper = document.createElement('div');
    wrapper.style.cssText = `
      position: absolute;
      left: -9999px;
      top: 0;
      width: 1080px;
      height: 1080px;
      overflow: hidden;
      font-family: 'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif;
    `;
    wrapper.appendChild(cardDOM);
    document.body.appendChild(wrapper);

    // 同时在预览区显示一个缩放版本（用户立即看到效果）
    const previewCard = buildCardDOM(emotion, copy);
    previewCard.style.cssText = 'width: 100%; height: 100%;';
    previewEl.appendChild(previewCard);

    // 用 html2canvas 截取全尺寸卡片（用于下载/分享）
    const canvas = await renderToCanvas(cardDOM);

    // 清理临时 DOM
    document.body.removeChild(wrapper);

    return canvas;
  }

  async function getCurrentCanvas() {
    const emotion = Xinxu.getCurrentEmotion();
    const copy = Xinxu.getCurrentCopy();
    if (!emotion || !copy) return null;
    return render({ emotion, copy });
  }

  return {
    render,
    getCurrentCanvas,
    EMOTION_COLORS,
  };
})();
