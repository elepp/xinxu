/**
 * 心绪 · 情绪卡片 — 分享 & 保存模块
 *
 * 职责：
 * 1. 下载 PNG（canvas.toBlob + <a> download）
 * 2. 移动端原生分享（Web Share API）
 * 3. PC 端复制到剪贴板（Clipboard API）
 * 4. 降级处理
 */

const XinxuShare = (function () {
  'use strict';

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
    // 尝试从预览区获取已渲染的 canvas
    const previewEl = document.getElementById('cardPreview');
    if (previewEl && typeof html2canvas !== 'undefined') {
      const cardEl = previewEl.querySelector('.xinxu-card');
      if (cardEl) {
        try {
          return await html2canvas(cardEl, {
            width: 1080,
            height: 1080,
            scale: 1,
            useCORS: true,
            backgroundColor: null,
            logging: false,
          });
        } catch (err) {
          console.warn('[XinxuShare] html2canvas on preview failed:', err);
        }
      }
    }

    // 降级：用 XinxuCard 重新渲染
    return await XinxuCard.getCurrentCanvas();
  }

  // ---- 下载 PNG ----
  /**
   * 下载卡片为 PNG 文件
   * @returns {Promise<void>}
   */
  async function downloadCard() {
    const canvas = await ensureCanvas();
    if (!canvas) {
      throw new Error('No canvas available for download');
    }

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to create blob'));
            return;
          }

          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = getFilename();
          a.style.display = 'none';
          document.body.appendChild(a);

          // 触发下载
          a.click();

          // 清理
          setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            resolve();
          }, 100);
        },
        'image/png',
        1.0
      );
    });
  }

  // ---- 原生分享（移动端） ----
  /**
   * 调用 Web Share API 分享图片
   * @returns {Promise<void>}
   */
  async function shareCard() {
    const canvas = await ensureCanvas();
    if (!canvas) {
      throw new Error('No canvas available for sharing');
    }

    // 将 canvas 转为 File
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, 'image/png', 1.0);
    });

    if (!blob) {
      throw new Error('Failed to create blob for sharing');
    }

    const file = new File([blob], getFilename(), { type: 'image/png' });

    // 检查 Web Share API 支持
    if (navigator.share && navigator.canShare) {
      try {
        const shareData = {
          title: '心绪 · 情绪卡片',
          text: `我刚刚用「心绪」生成了一张${Xinxu.getCurrentEmotion() || ''}情绪卡片`,
          files: navigator.canShare({ files: [file] }) ? [file] : [],
        };

        await navigator.share(shareData);
        return;
      } catch (err) {
        // 用户取消分享不算错误
        if (err.name === 'AbortError') {
          return;
        }
        console.warn('[XinxuShare] Web Share failed:', err);
      }
    }

    // 降级：复制图片到剪贴板
    try {
      await copyImageToClipboard(blob);
      return;
    } catch (err) {
      console.warn('[XinxuShare] Clipboard copy failed:', err);
    }

    // 最终降级：下载
    await downloadCard();
  }

  // ---- 复制图片到剪贴板 ----
  /**
   * 将图片 Blob 复制到系统剪贴板
   * @param {Blob} blob
   * @returns {Promise<void>}
   */
  async function copyImageToClipboard(blob) {
    if (!navigator.clipboard || !navigator.clipboard.write) {
      throw new Error('Clipboard API not supported');
    }

    try {
      // 尝试使用 ClipboardItem（部分浏览器支持图片）
      if (typeof ClipboardItem !== 'undefined') {
        const item = new ClipboardItem({ 'image/png': blob });
        await navigator.clipboard.write([item]);
        return;
      }
    } catch (err) {
      console.warn('[XinxuShare] ClipboardItem failed:', err);
    }

    // 降级：复制文字链接
    await navigator.clipboard.writeText('https://xinxu.cyou');
  }

  // ---- 公开接口 ----
  return {
    downloadCard,
    shareCard,
    copyImageToClipboard,
  };
})();
