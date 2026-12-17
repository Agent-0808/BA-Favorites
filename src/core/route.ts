import { CONFIG } from '../config';
import type { SplitMode } from './types';

/** 应用内页面路由；share 只保留原始 query，具体解析由分享模块负责。 */
export type PageRoute =
  | { name: 'start' }
  | { name: 'pick'; mode: SplitMode }
  | { name: 'result'; mode: SplitMode }
  | { name: 'share'; query: string }
  | { name: 'unknown' };

/** URL 中的 mode 参数转为是否皮肤拆分。 */
export function modeToSplitSkins(mode: SplitMode): boolean {
  return mode === '1';
}

/** 是否皮肤拆分转为 URL 中的 mode 参数。 */
export function splitSkinsToMode(splitSkins: boolean): SplitMode {
  return splitSkins ? '1' : '0';
}

/** 解析 hash 为页面路由；缺省或非法值按约定回落。 */
export function parseRoute(hash: string): PageRoute {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return { name: 'start' };

  const queryIndex = raw.indexOf('?');
  const path = queryIndex >= 0 ? raw.slice(0, queryIndex) : raw;
  const query = queryIndex >= 0 ? raw.slice(queryIndex + 1) : '';
  const normalized = path.startsWith('/') ? path : `/${path}`;

  if (normalized === CONFIG.route.paths.start || normalized === '/start') {
    return { name: 'start' };
  }

  if (normalized === CONFIG.route.paths.pick || normalized === CONFIG.route.paths.result) {
    const modeParam = new URLSearchParams(query).get('mode');
    // 缺省按默认模式；空串或其他值视为非法路由
    if (modeParam === null) {
      return {
        name: normalized === CONFIG.route.paths.pick ? 'pick' : 'result',
        mode: CONFIG.route.defaultMode
      };
    }
    if (modeParam === '0' || modeParam === '1') {
      return {
        name: normalized === CONFIG.route.paths.pick ? 'pick' : 'result',
        mode: modeParam
      };
    }
    return { name: 'unknown' };
  }

  if (normalized === CONFIG.route.paths.share) {
    return { name: 'share', query };
  }

  return { name: 'unknown' };
}

/** 把页面路由转为带前导 # 的 hash。 */
export function routeToHash(route: PageRoute): string {
  switch (route.name) {
    case 'start':
      return `#${CONFIG.route.paths.start}`;
    case 'pick':
      return `#${CONFIG.route.paths.pick}?mode=${route.mode}`;
    case 'result':
      return `#${CONFIG.route.paths.result}?mode=${route.mode}`;
    case 'share':
      return `#${CONFIG.route.paths.share}${route.query ? `?${route.query}` : ''}`;
    default:
      return `#${CONFIG.route.paths.start}`;
  }
}
