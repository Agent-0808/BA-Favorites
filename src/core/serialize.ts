import type { Student } from '../data/ba';

/** 调试存档文件的格式版本。 */
export const DEBUG_FILE_VERSION = 1;

interface DebugFileBase {
  version: number;
  /** 导出时角色/页面 id 的指纹，用于发现数据版本变化。 */
  data: string;
  splitSkins: boolean;
}

/** 完整 picker 存档：用于继续排序、调试 Picker 流程。 */
export interface DebugSaveFile extends DebugFileBase {
  kind: 'state';
  /** 原始 picker 存档，保留 savedAt 等额外字段。 */
  save: unknown;
}

/** 简易榜单：只有收藏顺序与设置，缺席的角色在导入时视为已淘汰。 */
export interface DebugFavoritesFile extends DebugFileBase {
  kind: 'favorites';
  favorites: string[];
  settings: unknown;
}

export type DebugFile = DebugSaveFile | DebugFavoritesFile;

/** 对角色与页面 id 生成短指纹，用于判断数据版本是否一致。 */
export function dataFingerprint(students: Student[]): string {
  let hash = 0x811c9dc5;
  const feed = (text: string): void => {
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  for (const student of students) {
    feed(`${student.id};`);
    for (const page of student.pages ?? []) feed(`${page.page_id},`);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** 把完整存档包装成调试文件文本。 */
export function encodeDebugSave(save: unknown, splitSkins: boolean, fingerprint: string): string {
  const file: DebugSaveFile = {
    kind: 'state',
    version: DEBUG_FILE_VERSION,
    data: fingerprint,
    splitSkins,
    save
  };
  return JSON.stringify(file, null, 2);
}

/** 把收藏顺序与设置包装成简易榜单文本。 */
export function encodeDebugFavorites(
  favorites: string[],
  settings: unknown,
  splitSkins: boolean,
  fingerprint: string
): string {
  const file: DebugFavoritesFile = {
    kind: 'favorites',
    version: DEBUG_FILE_VERSION,
    data: fingerprint,
    splitSkins,
    favorites,
    settings
  };
  return JSON.stringify(file, null, 2);
}

export interface DecodedDebugFile {
  file: DebugFile;
  /** 文件指纹与当前数据不一致。 */
  dataMismatch: boolean;
}

/** 解析调试文件；结构不合法时抛出可读错误。 */
export function parseDebugFile(
  text: string,
  fingerprint: string,
  isSnapshot: (value: unknown) => boolean
): DecodedDebugFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('不是合法的 JSON');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('文件内容不是对象');
  }
  const file = parsed as Partial<DebugFile> & { save?: unknown; favorites?: unknown; settings?: unknown };
  if (file.version !== DEBUG_FILE_VERSION) {
    throw new Error(`不支持的存档版本：${String(file.version)}`);
  }
  if (typeof file.splitSkins !== 'boolean') {
    throw new Error('缺少 splitSkins');
  }

  // 兼容早期没有 kind 的文件
  const kind = file.kind ?? (file.save !== undefined ? 'state' : 'favorites');
  if (kind === 'state') {
    if (!isSnapshot(file.save)) throw new Error('save 不是合法的 picker 存档');
    return {
      file: { kind: 'state', version: file.version, data: String(file.data ?? ''), splitSkins: file.splitSkins, save: file.save },
      dataMismatch: file.data !== fingerprint
    };
  }
  if (kind === 'favorites') {
    if (!Array.isArray(file.favorites) || !file.favorites.every(id => typeof id === 'string')) {
      throw new Error('favorites 不是字符串数组');
    }
    if (typeof file.settings !== 'object' || file.settings === null || Array.isArray(file.settings)) {
      throw new Error('settings 不是对象');
    }
    return {
      file: {
        kind: 'favorites',
        version: file.version,
        data: String(file.data ?? ''),
        splitSkins: file.splitSkins,
        favorites: file.favorites,
        settings: file.settings
      },
      dataMismatch: file.data !== fingerprint
    };
  }
  throw new Error('无法识别的存档类型');
}
