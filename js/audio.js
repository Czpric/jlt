/**
 * 统一日语语音管理器：
 * - 严格使用 ja-JP，禁止回退到中文/英文语音
 * - 异步等待 voiceschanged
 * - 播放前 cancel 上一条，防止重叠
 * - 支持接入外部专业音频接口（audioUrl / AudioProvider）
 */
export class JapaneseAudioManager {
  constructor(onStatusChange) {
    this.onStatusChange = onStatusChange || (() => {});
    this.voices = [];
    this.selectedVoice = null;
    this.voicesReady = false;
    this.activeToken = 0;
    this.currentAudio = null;
    this.customProvider = null; // 未来可注入专业音频解析器 (text, meta) => Promise<string|null>

    this._initSpeech();
  }

  _initSpeech() {
    if (!("speechSynthesis" in window)) {
      this.voicesReady = true;
      this.onStatusChange({ available: false, reason: "当前浏览器不支持语音合成（SpeechSynthesis）。" });
      return;
    }

    const load = () => {
      const list = window.speechSynthesis.getVoices() || [];
      this.voices = list.filter((v) => /^ja([-_]|$)/i.test(v.lang));
      this.selectedVoice =
        this.voices.find((v) => v.lang === "ja-JP") ||
        this.voices[0] ||
        null;
      this.voicesReady = true;
      if (!this.selectedVoice) {
        this.onStatusChange({
          available: false,
          reason: "未检测到设备日语语音（ja-JP）。请在系统设置中安装日语语音包，或接入独立音频资源。"
        });
      } else {
        this.onStatusChange({ available: true, voiceName: this.selectedVoice.name });
      }
    };

    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
  }

  stop() {
    this.activeToken += 1;
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  async speak(text, { rate = 0.95, audioUrl = null, meta = {} } = {}) {
    const cleanText = String(text || "").trim();
    if (!cleanText && !audioUrl) return false;

    this.stop();
    const token = this.activeToken;

    // 1. 优先尝试独立音频接口或明确提供的日语音频 URL
    let resolvedUrl = audioUrl;
    if (!resolvedUrl && typeof this.customProvider === "function") {
      try {
        resolvedUrl = await this.customProvider(cleanText, meta);
      } catch {
        resolvedUrl = null;
      }
    }
    if (token !== this.activeToken) return false;

    if (resolvedUrl) {
      return new Promise((resolve) => {
        const audio = new Audio(resolvedUrl);
        audio.playbackRate = rate;
        this.currentAudio = audio;
        audio.onended = () => { this.currentAudio = null; resolve(true); };
        audio.onerror = () => { this.currentAudio = null; resolve(false); };
        audio.play().catch(() => { this.currentAudio = null; resolve(false); });
      });
    }

    // 2. 严格使用 ja-JP 浏览器语音，禁止回退到其他语种
    if (!("speechSynthesis" in window)) {
      this.onStatusChange({ available: false, reason: "当前浏览器不支持日语语音播放。" });
      return false;
    }

    if (!this.voicesReady || !this.selectedVoice) {
      this.onStatusChange({
        available: false,
        reason: "未检测到可用日语语音（ja-JP），已阻止回退至其他语言。"
      });
      return false;
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "ja-JP";
    utterance.voice = this.selectedVoice;
    utterance.rate = rate;

    return new Promise((resolve) => {
      utterance.onend = () => resolve(token === this.activeToken);
      utterance.onerror = () => {
        if (token === this.activeToken) {
          this.onStatusChange({ available: false, reason: "日语语音播放失败，请重试。" });
        }
        resolve(false);
      };
      window.speechSynthesis.speak(utterance);
    });
  }
}

