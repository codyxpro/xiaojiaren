import { Converter } from 'opencc-js/cn2t';

const cnToTwp = Converter({ from: 'cn', to: 'twp' });

/**
 * Removes stray tokenization spaces that Gemini Live outputTranscription sometimes
 * inserts between adjacent Chinese characters or CJK punctuation, while keeping
 * spaces around English words and numbers intact.
 */
export function cleanupCjkSpaces(text: string): string {
  if (!text) return text;
  const cjk = '[\\u3400-\\u9fff\\u3000-\\u303f\\uff00-\\uffef]';
  const re = new RegExp(`(${cjk})[ \\t]+(${cjk})`, 'g');
  // Run twice to catch consecutive single-char gaps (e.g. "聽 得 好")
  return text.replace(re, '$1$2').replace(re, '$1$2');
}

/**
 * Converts Simplified Chinese characters and Mainland idioms to
 * Traditional Chinese (Taiwan standard and Taiwanese terminology).
 */
export function toTaiwanTraditional(text: string): string {
  if (!text) return text;
  if (!/[\u4e00-\u9fff]/.test(text)) return text;
  return cleanupCjkSpaces(cnToTwp(text));
}

/**
 * Normalizes text to Traditional Chinese (Taiwan) when the target/pane language
 * is zh-TW or zh-TW-nan, while leaving explicit zh-CN or other languages intact.
 */
export function formatTextForLanguage(text: string, langCode?: string): string {
  if (!text) return text;
  if (langCode === 'zh-TW' || langCode === 'zh-TW-nan') {
    return toTaiwanTraditional(text);
  }
  return text;
}
