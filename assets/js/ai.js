/**
 * 心绪 · 情绪卡片 — AI 文案生成模块
 *
 * 职责：
 * 1. DeepSeek API 调用（兼容 OpenAI 接口）
 * 2. 超时控制（2.5s → fallback）
 * 3. 重试逻辑（最多 2 次）
 * 4. 预置文案模板（兜底）
 * 5. 本地缓存（同情绪 24h）
 */

const XinxuAI = (function () {
  'use strict';

  // ---- 配置 ----
  const CONFIG = {
    API_URL: 'https://api.deepseek.com/v1/chat/completions',
    MODEL: 'deepseek-chat',
    TIMEOUT_MS: 2500,
    MAX_RETRIES: 2,
    CACHE_TTL_MS: 24 * 60 * 60 * 1000, // 24h
  };

  // ---- AI Prompt（PRD 第 5 节） ----
  function buildPrompt(emotion) {
    return [
      {
        role: 'system',
        content: '你是一个卡片文案生成器。只输出文案，不要任何解释。不要用第一人称"我"。不要用感叹号。字数控制在15字以内。风格：简洁、有诗意、不矫情。',
      },
      {
        role: 'user',
        content: `用户选择了情绪：「${emotion}」。请生成一句简短有质感的文案，配合这个情绪。`,
      },
    ];
  }

  // ---- 预置文案模板（兜底用，每个情绪 6-8 条） ----
  const FALLBACK_TEMPLATES = {
    '开心': [
      '今天的好消息比预想的多',
      '生活偶尔会站在你这边',
      '阳光正好落在该落的地方',
      '此刻值得被记住',
      '所有的刚刚好都来了',
    ],
    '激动': [
      '心跳在替你说 YES',
      '这一刻等了好久',
      '最好的事正在发生',
      '世界在这一秒亮了',
      '好像做梦一样真实',
    ],
    '难过': [
      '有些雨总会停的',
      '难过也是真实的一部分',
      '先让情绪待一会儿',
      '不是所有的日子都晴朗',
      '允许自己不开心',
    ],
    '烦躁': [
      '先深呼吸三次',
      '世界太吵，安静一下',
      '明天再想也来得及',
      '烦躁会过去的',
      '没有什么大不了的',
    ],
    'emo': [
      '有些情绪没有名字',
      '耳机里的歌比今天更懂我',
      '世界在转，我在原地',
      '深夜是情绪的放大镜',
      '安静地消化这一切',
    ],
    '看球': [
      '今晚的球赛不讲道理',
      '足球是圆的，什么都有可能',
      '不到终场哨响不要放弃',
      '这就是为什么我们爱足球',
      '热血沸腾的九十分钟',
    ],
  };

  // 通用兜底（当情绪不在以上列表时）
  const FALLBACK_GENERIC = [
    '此刻的心情，刚刚好',
    '每一刻都是独一无二的',
    '让情绪自然流淌',
  ];

  // ---- 缓存 ----
  function getCacheKey(emotion) {
    return `xinxu_ai_cache_${emotion}`;
  }

  function getFromCache(emotion) {
    try {
      const raw = localStorage.getItem(getCacheKey(emotion));
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (Date.now() - data.ts > CONFIG.CACHE_TTL_MS) {
        localStorage.removeItem(getCacheKey(emotion));
        return null;
      }
      return data.copy;
    } catch {
      return null;
    }
  }

  function setCache(emotion, copy) {
    try {
      localStorage.setItem(
        getCacheKey(emotion),
        JSON.stringify({ copy, ts: Date.now() })
      );
    } catch {
      // localStorage 满或不可用时静默失败
    }
  }

  // ---- DeepSeek API 调用 ----
  async function callAPI(emotion, signal) {
    const response = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model: CONFIG.MODEL,
        messages: buildPrompt(emotion),
        max_tokens: 64,
        temperature: 0.8,
        stream: false,
      }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('Empty API response');
    }
    return content;
  }

  // ---- 公共 API ----
  /**
   * 生成情绪文案
   * @param {string} emotion - 情绪名称
   * @returns {Promise<string>}
   */
  async function generateCopy(emotion) {
    // 1. 检查缓存
    const cached = getFromCache(emotion);
    if (cached) return cached;

    // 2. 尝试 API（带超时 + 重试）
    let lastError = null;

    for (let attempt = 0; attempt <= CONFIG.MAX_RETRIES; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), CONFIG.TIMEOUT_MS);

      try {
        const copy = await callAPI(emotion, controller.signal);
        clearTimeout(timeoutId);

        // 缓存结果
        setCache(emotion, copy);
        return copy;
      } catch (err) {
        clearTimeout(timeoutId);
        lastError = err;

        if (attempt < CONFIG.MAX_RETRIES) {
          // 指数退避：200ms, 400ms
          await new Promise((r) => setTimeout(r, 200 * Math.pow(2, attempt)));
        }
      }
    }

    // 3. API 全部失败 → 使用预置模板
    console.warn('[XinxuAI] All API attempts failed, using fallback:', lastError?.message);
    return getFallbackCopy(emotion);
  }

  /**
   * 获取预置文案（用于兜底或「换一张」超过 3 次）
   * @param {string} emotion
   * @returns {string}
   */
  function getFallbackCopy(emotion) {
    const templates = FALLBACK_TEMPLATES[emotion] || FALLBACK_GENERIC;
    return templates[Math.floor(Math.random() * templates.length)];
  }

  // ---- 公开接口 ----
  return {
    generateCopy,
    getFallbackCopy,
  };
})();
