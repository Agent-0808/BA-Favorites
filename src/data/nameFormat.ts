import type { NameLang } from '../core/types';

/**
 * 姓名拼接规则：数据中姓与名分离存储，完整名称按语言自行拼接。
 * 示例：聖園ミカ（応援団） / 桃井(女僕) / 모모이(메이드) / Momoi (Maid)
 */
interface NameFormat {
  /** 姓与名之间的连接符。 */
  separator: string;
  left: string;
  right: string;
  /** 括号前是否有空格（en 的空格同时是断行点）。 */
  spaceBeforeBracket: boolean;
}

const NAME_FORMAT: Record<NameLang, NameFormat> = {
  kivo: { separator: '', left: '(', right: ')', spaceBeforeBracket: false },
  jp: { separator: '', left: '（', right: '）', spaceBeforeBracket: false },
  en: { separator: ' ', left: '(', right: ')', spaceBeforeBracket: true },
  kr: { separator: ' ', left: '(', right: ')', spaceBeforeBracket: false },
  tw: { separator: '', left: '(', right: ')', spaceBeforeBracket: false },
  cn: { separator: '', left: '(', right: ')', spaceBeforeBracket: false }
};

export function getNameFormat(lang: NameLang): NameFormat {
  return NAME_FORMAT[lang];
}

/**
 * 姓 + 名拼接：showFamily 为假时只显示名；缺姓或缺名时直接返回另一个，
 * 保证关闭姓氏时不会出现空名。
 */
export function joinName(family: string, given: string, lang: NameLang, showFamily: boolean): string {
  if (!showFamily) return given || family;
  if (!family) return given;
  if (!given) return family;
  return family + getNameFormat(lang).separator + given;
}

/** 完整名称：姓名拼接结果 + 括号包裹的皮肤名；皮肤为空时不加括号。 */
export function formatFullName(
  family: string,
  given: string,
  skin: string,
  lang: NameLang,
  showFamily: boolean
): string {
  const base = joinName(family, given, lang, showFamily);
  if (!base || !skin) return base;
  const fmt = getNameFormat(lang);
  const prefix = fmt.spaceBeforeBracket ? ' ' : '';
  return `${base}${prefix}${fmt.left}${skin}${fmt.right}`;
}
