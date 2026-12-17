import { CONFIG } from '../config';
import { modeToSplitSkins } from './route';
import type { BaSettings, ServerScope, SplitMode } from './types';

/** 分享链接解析成功后的数据。 */
export interface ShareData {
    mode: SplitMode;
    splitSkins: boolean;
    /** 带 s/p 前缀的排名 id，已去重并按上限截断。 */
    favoriteIds: string[];
    /** 根据分享参数还原出的完整设置，用于重建统计基准 roster。 */
    settings: BaSettings;
    /** 超过上限被截断的数量。 */
    omitted: number;
    /** 非数字等无效条目的数量。 */
    invalid: number;
}

export type ShareParseResult =
    | { ok: true; data: ShareData }
    | { ok: false; message: string };

const SERVER_SCOPES: ServerScope[] = ['all', 'jp', 'global', 'cn'];

/** 范围开关位掩码：bit0 学生、bit1 NPC、bit2 NPC学生、bit3 杂鱼、bit4 其他、bit5 只有名字。 */
function encodeFlags(settings: BaSettings): number {
    return (
        (settings.includeStudents ? 1 : 0) |
        (settings.includeNpcs ? 2 : 0) |
        (settings.includeNpcStudents ? 4 : 0) |
        (settings.includeMobs ? 8 : 0) |
        (settings.includeOthers ? 16 : 0) |
        (settings.includeNameOnly ? 32 : 0)
    );
}

const DEFAULT_FLAGS = encodeFlags(CONFIG.defaultSettings);

/** 解析逗号分隔的数字 id，过滤非法项、去重并按上限截断。 */
function parseNumericIds(value: string, max: number): { ids: string[]; omitted: number; invalid: number } {
    const seen = new Set<string>();
    const ids: string[] = [];
    let invalid = 0;
    for (const part of value.split(',')) {
        const text = part.trim();
        if (!text) continue;
        if (!/^\d+$/.test(text)) {
            invalid++;
            continue;
        }
        if (seen.has(text)) continue;
        seen.add(text);
        ids.push(text);
    }
    const omitted = Math.max(0, ids.length - max);
    return { ids: ids.slice(0, max), omitted, invalid };
}

/** 解析学校 id 列表，只保留正整数并去重。 */
function parseSchoolIds(value: string | null): number[] {
    if (!value) return [];
    const seen = new Set<number>();
    const ids: number[] = [];
    for (const part of value.split(',')) {
        const text = part.trim();
        if (!/^\d+$/.test(text)) continue;
        const id = Number(text);
        if (!Number.isSafeInteger(id) || id <= 0 || seen.has(id)) continue;
        seen.add(id);
        ids.push(id);
        if (ids.length >= CONFIG.share.maxSchools) break;
    }
    return ids;
}

/** 解析 #/share 的 query 参数；失败时返回可读原因。 */
export function parseShareQuery(query: string): ShareParseResult {
    const params = new URLSearchParams(query);
    if (params.get('v') !== String(CONFIG.share.version)) {
        return { ok: false, message: '不支持的分享链接版本' };
    }

    const modeParam = params.get('mode') ?? CONFIG.route.defaultMode;
    if (modeParam !== '0' && modeParam !== '1') {
        return { ok: false, message: '分享链接的模式参数无效' };
    }
    const mode: SplitMode = modeParam;
    const splitSkins = modeToSplitSkins(mode);

    const { ids, omitted, invalid } = parseNumericIds(params.get('ids') ?? '', CONFIG.share.maxItems);
    if (ids.length === 0) {
        return { ok: false, message: '分享链接中没有有效的角色' };
    }
    const prefix = splitSkins ? 'p' : 's';
    const favoriteIds = ids.map(id => `${prefix}${id}`);

    const flagsParam = params.get('f');
    let flags = DEFAULT_FLAGS;
    if (flagsParam !== null && /^\d+$/.test(flagsParam)) {
        const value = Number(flagsParam);
        if (value >= 0 && value <= 63) flags = value;
    }
    const scopeParam = params.get('sv');
    const serverScope: ServerScope = scopeParam && SERVER_SCOPES.includes(scopeParam as ServerScope)
        ? (scopeParam as ServerScope)
        : CONFIG.defaultSettings.serverScope;

    const settings: BaSettings = {
        ...CONFIG.defaultSettings,
        splitSkins,
        includeStudents: (flags & 1) !== 0,
        includeNpcs: (flags & 2) !== 0,
        includeNpcStudents: (flags & 4) !== 0,
        includeMobs: (flags & 8) !== 0,
        includeOthers: (flags & 16) !== 0,
        includeNameOnly: (flags & 32) !== 0,
        serverScope,
        studentSchools: parseSchoolIds(params.get('ss')),
        npcSchools: parseSchoolIds(params.get('ns'))
    };

    return {
        ok: true,
        data: { mode, splitSkins, favoriteIds, settings, omitted, invalid }
    };
}

/** 把收藏 id、设置与模式编码为 #/share 的 hash。 */
export function buildShareHash(
    favorites: string[],
    settings: BaSettings,
    mode: SplitMode
): { hash: string; omitted: number } {
    const prefix = mode === '1' ? 'p' : 's';
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const id of favorites) {
        if (!id.startsWith(prefix)) continue;
        const numeric = id.slice(prefix.length);
        if (!/^\d+$/.test(numeric) || seen.has(numeric)) continue;
        seen.add(numeric);
        ids.push(numeric);
    }

    const omitted = Math.max(0, ids.length - CONFIG.share.maxItems);
    const included = ids.slice(0, CONFIG.share.maxItems);
    const parts = [`v=${CONFIG.share.version}`, `mode=${mode}`, `ids=${included.join(',')}`];
    const flags = encodeFlags(settings);
    if (flags !== DEFAULT_FLAGS) parts.push(`f=${flags}`);
    if (settings.serverScope !== CONFIG.defaultSettings.serverScope) parts.push(`sv=${settings.serverScope}`);
    if (settings.studentSchools.length > 0) parts.push(`ss=${settings.studentSchools.join(',')}`);
    if (settings.npcSchools.length > 0) parts.push(`ns=${settings.npcSchools.join(',')}`);

    return { hash: `#${CONFIG.route.paths.share}?${parts.join('&')}`, omitted };
}

/** 基于当前站点地址生成完整分享链接，清掉原有 search 与 hash。 */
export function buildShareUrl(
    favorites: string[],
    settings: BaSettings,
    mode: SplitMode,
    baseUrl: string
): { url: string; omitted: number } {
    const { hash, omitted } = buildShareHash(favorites, settings, mode);
    const base = new URL(baseUrl);
    base.search = '';
    base.hash = '';
    return { url: `${base.toString()}${hash}`, omitted };
}
