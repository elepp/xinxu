/**
 * 心绪 · 情绪卡片 — 主控模块
 *
 * 职责：
 * 1. 应用状态管理（SELECTING → GENERATING → PREVIEWING）
 * 2. 视图切换
 * 3. 情绪点击事件绑定
 * 4. 「换一张」逻辑（计数 + 降级）
 * 5. 全局命名空间 Xinxu
 */

const Xinxu = (function () {
  'use strict';

  // ---- 状态常量 ----
  const STATE = {
    SELECTING: 'selecting',
    GENERATING: 'generating',
    PREVIEWING: 'previewing',
  };

  // ---- DOM 引用 ----
  const $ = (id) => document.getElementById(id);
  const viewSelect = $('view-select');
  const viewLoading = $('view-loading');
  const viewCard = $('view-card');
  const emotionGrid = $('emotionGrid');
  const btnRetry = $('btnRetry');
  const btnSave = $('btnSave');
  const btnShare = $('btnShare');
  const retryCountEl = $('retryCount');
  const loadingText = $('loadingText');

  // ---- 状态 ----
  let appState = STATE.SELECTING;
  let currentEmotion = null;
  let currentCardCopy = null;
  let retryCount = 0;
  const MAX_RETRY = 3;

  // ---- 视图切换 ----
  function showView(view) {
    [viewSelect, viewLoading, viewCard].forEach((v) => v.classList.remove('active'));
    view.classList.add('active');
  }

  // ---- Toast 提示 ----
  let toastTimer = null;
  function showToast(msg, duration) {
    const toast = $('errorToast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), duration || 2000);
  }

  // ---- 核心流程 ----
  async function handleEmotionSelect(emotion, color) {
    if (appState === STATE.GENERATING) return; // 防重复点击

    currentEmotion = emotion;
    retryCount = 0;
    updateRetryUI();

    appState = STATE.GENERATING;
    showView(viewLoading);
    loadingText.textContent = '正在生成你的情绪卡片...';

    try {
      // 调用 AI 生成文案
      const copy = await XinxuAI.generateCopy(emotion);
      currentCardCopy = copy;
      await renderCard(emotion, copy);
    } catch (err) {
      console.error('[Xinxu] Card generation failed:', err);
      showToast('生成失败，再试一次？');
      appState = STATE.SELECTING;
      showView(viewSelect);
    }
  }

  async function renderCard(emotion, copy) {
    // 让 card.js 渲染卡片 DOM
    const canvas = await XinxuCard.render({ emotion, copy });
    if (!canvas) {
      throw new Error('Card rendering returned no canvas');
    }

    // 显示卡片预览
    appState = STATE.PREVIEWING;
    showView(viewCard);
    updateRetryUI();
  }

  // ---- 「换一张」逻辑 ----
  async function handleRetry() {
    if (appState !== STATE.PREVIEWING) return;

    retryCount++;
    updateRetryUI();

    if (retryCount >= MAX_RETRY) {
      // 超过最大次数，走兜底模板
      btnRetry.disabled = true;
      loadingText.textContent = '正在为你挑选最佳文案...';
      showView(viewLoading);

      const fallbackCopy = XinxuAI.getFallbackCopy(currentEmotion);
      currentCardCopy = fallbackCopy;
      await renderCard(currentEmotion, fallbackCopy);
      showToast('已为你精选最佳文案');
      return;
    }

    // 正常换一张：重新请求 AI
    loadingText.textContent = `换一张 (${retryCount}/${MAX_RETRY})...`;
    showView(viewLoading);
    appState = STATE.GENERATING;

    try {
      const copy = await XinxuAI.generateCopy(currentEmotion);
      currentCardCopy = copy;
      await renderCard(currentEmotion, copy);
    } catch (err) {
      console.error('[Xinxu] Retry failed:', err);
      // 降级：用预置模板
      const fallbackCopy = XinxuAI.getFallbackCopy(currentEmotion);
      currentCardCopy = fallbackCopy;
      await renderCard(currentEmotion, fallbackCopy);
      showToast('已使用精选文案');
    }
  }

  function updateRetryUI() {
    retryCountEl.textContent = `${retryCount}/${MAX_RETRY}`;
    if (retryCount >= MAX_RETRY) {
      btnRetry.disabled = true;
    } else {
      btnRetry.disabled = false;
    }
  }

  // ---- 保存 & 分享 ----
  async function handleSave() {
    if (appState !== STATE.PREVIEWING) return;
    try {
      await XinxuShare.downloadCard();
      showToast('✅ 已保存到相册');
    } catch (err) {
      console.error('[Xinxu] Save failed:', err);
      showToast('保存失败，请长按图片保存');
    }
  }

  async function handleShare() {
    if (appState !== STATE.PREVIEWING) return;
    try {
      await XinxuShare.shareCard();
    } catch (err) {
      console.error('[Xinxu] Share failed:', err);
      showToast('分享失败，请截图分享');
    }
  }

  // ---- 事件绑定 ----
  function init() {
    // 情绪按钮：事件委托
    emotionGrid.addEventListener('click', function (e) {
      const btn = e.target.closest('.emotion-btn');
      if (!btn) return;
      const emotion = btn.dataset.emotion;
      const color = btn.dataset.color;
      handleEmotionSelect(emotion, color);
    });

    // 「换一张」
    btnRetry.addEventListener('click', handleRetry);

    // 「保存到相册」
    btnSave.addEventListener('click', handleSave);

    // 「分享」
    btnShare.addEventListener('click', handleShare);

    // 初始状态
    showView(viewSelect);
    appState = STATE.SELECTING;
  }

  // ---- DOM 就绪后启动 ----
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // ---- 公开 API（仅供调试/扩展） ----
  return {
    STATE,
    getState: () => appState,
    getCurrentEmotion: () => currentEmotion,
    getCurrentCopy: () => currentCardCopy,
  };
})();
