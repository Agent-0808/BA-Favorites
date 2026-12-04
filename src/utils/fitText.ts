import { CONFIG } from '../config';

/**
 * 单行文本字号自适应：先恢复 CSS 默认字号，宽度不足时按溢出比例算出目标字号，
 * 再逐级微调到 CONFIG.nameFit.minFontSize；仍放不下则由 CSS 的省略号截断。
 * 元素不可见（clientWidth 为 0）时只恢复默认字号，不做测量。
 */
export function fitSingleLineText(elements: Iterable<HTMLElement>): void {
  const minSize = CONFIG.nameFit.minFontSize;
  for (const el of elements) {
    // 每次重算先恢复默认字号，避免沿用上一次的缩小结果
    el.style.fontSize = '';
    const available = el.clientWidth;
    if (available <= 0) continue;

    let size = parseFloat(getComputedStyle(el).fontSize);
    if (!Number.isFinite(size) || size <= minSize) continue;

    const ratio = el.scrollWidth / available;
    if (ratio > 1) {
      size = Math.max(minSize, Math.floor(size / ratio));
      el.style.fontSize = `${size}px`;
    }

    // 按比例换算受字形取整影响，再逐级微调 1px 直到下限
    while (el.scrollWidth > el.clientWidth && size > minSize) {
      size -= 1;
      el.style.fontSize = `${size}px`;
    }
  }
}
