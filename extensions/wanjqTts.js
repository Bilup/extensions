// Name: Text to Speech
// ID: wanjqTts
// Description: The speech extension built into Scratch doesn't work, so I made one myself!
// By: 神笑云猫 <https://shenxiaoyunmao.pages.dev>
// License: MIT

(function (Scratch) {
  'use strict';

  // ===== 可配置：接口地址与参数名 =====
  const TTS_ENDPOINT = 'https://tts.wanjq.com/tts';
  const PARAM_TEXT = 't'; // 文本参数名
  const PARAM_VOICE = 'v'; // 音色参数名
  const DEFAULT_VOICE = 'zh-CN-XiaoxiaoNeural';

  // 音色下拉菜单：text 走翻译（value 为接口真正需要的音色代码）。
  // 这里必须是字面量数组，构建脚本要静态分析出每个 Scratch.translate() 的字符串。
  const VOICE_MENU_ITEMS = [
    {
      text: Scratch.translate({ id: 'voice.xiaoxiao', default: 'Xiaoxiao (Chinese, female)' }),
      value: 'zh-CN-XiaoxiaoNeural'
    },
    {
      text: Scratch.translate({ id: 'voice.xiaoyi', default: 'Xiaoyi (Chinese, female, lively)' }),
      value: 'zh-CN-XiaoyiNeural'
    },
    {
      text: Scratch.translate({ id: 'voice.yunjian', default: 'Yunjian (Chinese, male, steady)' }),
      value: 'zh-CN-YunjianNeural'
    },
    {
      text: Scratch.translate({ id: 'voice.yunxi', default: 'Yunxi (Chinese, male, sunny)' }),
      value: 'zh-CN-YunxiNeural'
    },
    {
      text: Scratch.translate({ id: 'voice.yunyang', default: 'Yunyang (Chinese, male, news)' }),
      value: 'zh-CN-YunyangNeural'
    },
    {
      text: Scratch.translate({ id: 'voice.aria', default: 'Aria (English, female)' }),
      value: 'en-US-AriaNeural'
    },
    {
      text: Scratch.translate({ id: 'voice.jenny', default: 'Jenny (English, female, multilingual)' }),
      value: 'en-US-JennyNeural'
    },
    {
      text: Scratch.translate({ id: 'voice.guy', default: 'Guy (English, male)' }),
      value: 'en-US-GuyNeural'
    }
  ];

  // 统一请求：走 Scratch.fetch（会走权限授权，桌面版可绕 CORS）
  async function httpFetch(url) {
    if (typeof Scratch.canFetch === 'function') {
      const ok = await Scratch.canFetch(url);
      if (!ok) throw new Error('用户拒绝了网络访问权限：' + url);
    }
    return Scratch.fetch(url);
  }

  class TtsExtension {
    constructor() {
      this._playing = null;
      this._ctx = null;
    }

    getInfo() {
      return {
        id: 'wanjqTts',
        name: Scratch.translate({ id: 'extensionName', default: 'Text to Speech' }),
        description: Scratch.translate({
          id: 'extensionDescription',
          default: "The speech extension built into Scratch doesn't work, so I made one myself!"
        }),
        color1: '#4C97FF',
        color2: '#3373CC',
        blocks: [
          {
            opcode: 'readAloud',
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate({ id: 'readAloud', default: 'read [TEXT] with voice [VOICE]' }),
            arguments: {
              TEXT: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: Scratch.translate({
                  id: 'defaultText',
                  default: 'Hello, welcome to the text to speech extension'
                })
              },
              VOICE: {
                type: Scratch.ArgumentType.STRING,
                menu: 'VOICE_MENU',
                defaultValue: DEFAULT_VOICE
              }
            }
          },
          {
            opcode: 'readMix',
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate({
              id: 'readMix',
              default: 'read [TEXT] in Chinese and English with voice [VOICE]'
            }),
            arguments: {
              TEXT: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: Scratch.translate({
                  id: 'defaultMixedText',
                  default: 'Today we learn Python for loops and API calls'
                })
              },
              VOICE: {
                type: Scratch.ArgumentType.STRING,
                menu: 'VOICE_MENU',
                defaultValue: DEFAULT_VOICE
              }
            }
          },
          {
            opcode: 'stopRead',
            blockType: Scratch.BlockType.COMMAND,
            text: Scratch.translate({ id: 'stopRead', default: 'stop reading' })
          }
        ],
        menus: {
          VOICE_MENU: {
            acceptReporters: true,
            items: VOICE_MENU_ITEMS
          }
        }
      };
    }

    _audioCtx() {
      if (!this._ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error('当前环境不支持 Web Audio，无法播放朗读音频');
        this._ctx = new AC();
      }
      // 浏览器自动播放策略：被挂起时在用户手势里恢复
      if (this._ctx.state === 'suspended') {
        this._ctx.resume().catch(() => {});
      }
      return this._ctx;
    }

    // 核心：拉接口 -> 解码 -> 播放，返回 Promise（读完才继续）
    async _speak(text, voice) {
      if (!text) return;
      const url = `${TTS_ENDPOINT}?${PARAM_TEXT}=${encodeURIComponent(text)}&${PARAM_VOICE}=${encodeURIComponent(voice)}`;
      try {
        const res = await httpFetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        const ctx = this._audioCtx();
        const audio = await ctx.decodeAudioData(buf);
        await this._playBuffer(audio);
      } catch (e) {
        console.error(
          '[朗读拓展] 合成/播放失败：',
          e,
          '\n地址：',
          url,
          '\n提示：若是 CORS/网络错误，请用非沙箱模式加载，桌面版再勾选「允许扩展访问任何网站」'
        );
      }
    }

    _playBuffer(audioBuffer) {
      return new Promise((resolve) => {
        const ctx = this._audioCtx();
        if (this._playing) {
          try {
            this._playing.stop();
          } catch (e) {}
        }
        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        src.connect(ctx.destination);
        src.onended = () => {
          this._playing = null;
          resolve();
        };
        this._playing = src;
        src.start(0);
      });
    }

    // 积木：朗读（读完才继续）
    readAloud(args) {
      return this._speak(String(args.TEXT), String(args.VOICE));
    }

    // 积木：中英混读。接口自带混读能力，直接把原文交给服务端即可，
    // 中文音色即可触发中英自动切换（英文片段由接口用英文音色读）。
    readMix(args) {
      return this._speak(String(args.TEXT), String(args.VOICE));
    }

    // 积木：停止朗读
    stopRead() {
      if (this._playing) {
        try {
          this._playing.stop();
        } catch (e) {}
        this._playing = null;
      }
    }
  }

  // 优先按非沙箱注册；若运行环境只支持沙箱，退回 defineExtension
  // （defineExtension 只在部分运行时提供，@turbowarp/types 未收录，这里用 any 兜底）
  const legacyScratch = /** @type {any} */ (Scratch);
  const ext = new TtsExtension();
  if (Scratch.extensions && typeof Scratch.extensions.register === 'function') {
    Scratch.extensions.register(ext);
  } else if (typeof legacyScratch.defineExtension === 'function') {
    legacyScratch.defineExtension(TtsExtension);
  } else {
    console.error('[朗读拓展] 当前环境不支持自定义扩展注册 API。');
  }
})(Scratch);
