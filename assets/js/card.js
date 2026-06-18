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

  // ---- 情绪配色方案 ----
  const EMOTION_COLORS = {
    '开心': { bg: '#FFD93D', text: '#1a1a1a', emoji: '😊' },
    '激动': { bg: '#FF6B35', text: '#ffffff', emoji: '😆' },
    '难过': { bg: '#6C8EB2', text: '#ffffff', emoji: '😢' },
    '烦躁': { bg: '#8B7EAA', text: '#ffffff', emoji: '😤' },
    'emo':  { bg: '#6C5CE7', text: '#ffffff', emoji: '🫠' },
    '看球': { bg: '#E74C3C', text: '#ffffff', emoji: '🔥' },
  };

  const DEFAULT_COLOR = { bg: '#1a1a1a', text: '#ffffff', emoji: '😊' };

  // ---- 卡片 DOM 构建 ----
  function buildCardDOM(emotion, copy) {
    const config = EMOTION_COLORS[emotion] || DEFAULT_COLOR;
    const today = formatDate(new Date());

    // 创建卡片容器
    const card = document.createElement('div');
    card.className = 'xinxu-card';
    card.style.background = `linear-gradient(135deg, ${config.bg}22, ${config.bg}66), #1a1a1a`;
    card.style.color = config.text;

    card.innerHTML = `
      <div class="xinxu-card-emojii">${config.emoji}</div>
      <div class="xinxu-card-emotion">${emotion}</div>
      <div class="xinxu-card-copy">${escapeHtml(copy)}</div>
      <div class="xinxu-card-footer">
        <span>${today}</span>
        <span class="xinxu-card-watermark">心绪</span>
      </div>
    `;

    return card;
  }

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

  // ---- html2canvas 渲染 ----
  async function renderToCanvas(cardDOM) {
    // 确保 html2canvas 已加载
    if (typeof html2canvas === 'undefined') {
      console.warn('[XinxuCard] html2canvas not loaded, using fallback');
      return null;
    }

    try {
      const canvas = await html2canvas(cardDOM, {
        width: 1080,
        height: 1080,
        scale: 1,
        useCORS: true,
        backgroundColor: null,
        logging: false,
      });
      return canvas;
    } catch (err) {
      console.error('[XinxuCard] html2canvas failed:', err);
      return null;
    }
  }

  // ---- 公共 API ----
  /**
   * 渲染卡片到预览区域，并返回 canvas
   * @param {Object} params
   * @param {string} params.emotion - 情绪名称
   * @param {string} params.copy - 文案内容
   * @returns {Promise<HTMLCanvasElement|null>}
   */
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
    wrapper.style.cssText = 'position:absolute;left:-9999px;top:0;width:1080px;height:1080px;overflow:hidden;';
    wrapper.appendChild(cardDOM);
    document.body.appendChild(wrapper);

    // 同时在预览区显示一个缩放版本
    const previewCard = buildCardDOM(emotion, copy);
    previewCard.style.cssText = 'width:100%;height:100%;';
    previewEl.appendChild(previewCard);

    // 用 html2canvas 截取全尺寸卡片
    const canvas = await renderToCanvas(cardDOM);

    // 清理临时 DOM
    document.body.removeChild(wrapper);

    return canvas;
  }

  /**
   * 获取当前卡片的 canvas（用于分享/下载）
   * @returns {Promise<HTMLCanvasElement|null>}
   */
  async function getCurrentCanvas() {
    const emotion = Xinxu.getCurrentEmotion();
    const copy = Xinxu.getCurrentCopy();
    if (!emotion || !copy) return null;
    return render({ emotion, copy });
  }

  // ---- 公开接口 ----
  return {
    render,
    getCurrentCanvas,
    EMOTION_COLORS,
  };
})();
