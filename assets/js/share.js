/**
 * 心绪 · 情绪卡片 — 分享 & 保存模块
 *
 * 职责：
 * 1. 微信环境检测
 * 2. 微信内：显示图片 + 引导长按保存
 * 3. 浏览器内：canvas.toBlob + <a> download
 * 4. 分享：检测 Web Share API，降级为保存引导
 */

const XinxuShare = (function () {
  'use strict';

  // ---- 环境检测 ----
  function isWeChat() {
    return /MicroMessenger/i.test(navigator.userAgent);
  }

  function isMobile() {
    return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  }

  // ---- 工具函数 ----
  function formatDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}${m}${day}`;
  }

  function getFilename() {
    const emotion = Xinxu.getCurrentEmotion() || 'card';
    return `xinxu_${emotion}_${formatDate(new Date())}.png`;
  }

  // ---- 获取当前卡片 canvas ----
  async function ensureCanvas() {
    const previewEl = document.getElementById('cardPreview');
    if (previewEl && typeof html2canvas !== 'undefined') {
      const cardEl = previewEl.querySelector('.xinxu-card');
      if (cardEl) {
        try {
          return await html2canvas(cardEl, {
            width: 1080,
            height: 1080,
            scale: 2,
            useCORS: true,
            backgroundColor: null,
            logging: false,
          });
        } catch (err) {
          console.warn('[XinxuShare] html2canvas on preview failed:', err);
        }
      }
    }
    return await XinxuCard.getCurrentCanvas();
  }

  // ---- 微信内保存：显示图片 + 引导长按 ----
  async function showImageForLongPress(canvas) {
    return new Promise((resolve) => {
      // 创建全屏遮罩
      const overlay = document.createElement('div');
      overlay.id = 'saveOverlay';
      overlay.style.cssText = `
        position: fixed; inset: 0; z-index: 9999;
        background: rgba(0,0,0,0.92);
        display: flex; flex-direction: column;
        align-items: center; justify-content: center;
        padding: 20px;
      `;

      // 图片说明文字
      const tipTop = document.createElement('div');
      tipTop.style.cssText = `
        color: rgba(255,255,255,0.9); font-size: 16px;
        margin-bottom: 16px; text-align: center;
        font-family: -apple-system, sans-serif;
      `;
      tipTop.textContent = '长按图片保存到手机';

      // 将 canvas 转为图片
      const img = document.createElement('img');
      img.style.cssText = `
        max-width: 90vw; max-height: 70vh;
        border-radius: 12px; box-shadow: 0 8px 40px rgba(0,0,0,0.5);
      `;
      img.src = canvas.toDataURL('image/png', 1.0);

      // 关闭按钮
      const closeBtn = document.createElement('button');
      closeBtn.style.cssText = `
        margin-top: 20px; padding: 12px 32px;
        background: rgba(255,255,255,0.15); border: 1px solid rgba(255,255,255,0.3);
        color: #fff; font-size: 15px; border-radius: 24px;
        font-family: -apple-system, sans-serif; cursor: pointer;
      `;
      closeBtn.textContent = '完成';

      // 底部提示
      const tipBottom = document.createElement('div');
      tipBottom.style.cssText = `
        color: rgba(255,255,255,0.5); font-size: 12px;
        margin-top: 12px; text-align: center;
        font-family: -apple-system, sans-serif;
      `;
      tipBottom.textContent = '保存后可发送给好友或分享到朋友圈';

      overlay.appendChild(tipTop);
      overlay.appendChild(img);
      overlay.appendChild(closeBtn);
      overlay.appendChild(tipBottom);
      document.body.appendChild(overlay);

      // 关闭逻辑
      function close() {
        overlay.remove();
        resolve();
      }
      closeBtn.addEventListener('click', close);
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) close();
      });
    });
  }

  // ---- 浏览器内下载 ----
  async function downloadCard() {
    const canvas = await ensureCanvas();
    if (!canvas) throw new Error('No canvas available');

    // 微信内：显示图片引导长按
    if (isWeChat()) {
      await showImageForLongPress(canvas);
      return;
    }

    // 浏览器内：直接下载
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) { reject(new Error('Failed to create blob')); return; }

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = getFilename();
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();

        setTimeout(() => {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          resolve();
        }, 100);
      }, 'image/png', 1.0);
    });
  }

  // ---- 分享 ----
  async function shareCard() {
    const canvas = await ensureCanvas();
    if (!canvas) throw new Error('No canvas available');

    // 微信内：直接显示图片引导长按（微信不支持 Web Share API）
    if (isWeChat()) {
      await showImageForLongPress(canvas);
      return;
    }

    // 非微信 + 支持 Web Share API：原生分享
    if (navigator.share && navigator.canShare) {
      const blob = await new Promise((resolve) => {
        canvas.toBlob(resolve, 'image/png', 1.0);
      });
      if (blob) {
        const file = new File([blob], getFilename(), { type: 'image/png' });
        try {
          await navigator.share({
            title: '心绪 · 情绪卡片',
            text: `我刚刚用「心绪」生成了一张${Xinxu.getCurrentEmotion() || ''}情绪卡片`,
            files: navigator.canShare({ files: [file] }) ? [file] : [],
          });
          return;
        } catch (err) {
          if (err.name === 'AbortError') return; // 用户取消
          console.warn('[XinxuShare] Web Share failed:', err);
        }
      }
    }

    // 降级：显示图片引导长按保存
    await showImageForLongPress(canvas);
  }

  return {
    downloadCard,
    shareCard,
  };
})();
