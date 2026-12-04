import { CONFIG } from '../config';
import type { NameLang, UiSettings } from '../core/types';

/** 名称显示设置变更后广播，选择页监听并重算名称。 */
export const UI_SETTINGS_CHANGED_EVENT = 'ui-settings-changed';

let uiSettings: UiSettings = loadUiSettings();

function isNameLang(value: unknown): value is NameLang {
  return typeof value === 'string' && CONFIG.nameDisplay.languages.some(item => item.code === value);
}

/** 读取全局 UI 设置；缺失或非法字段回落默认值。 */
export function loadUiSettings(): UiSettings {
  const settings: UiSettings = { ...CONFIG.nameDisplay.defaultSettings };
  try {
    const raw = localStorage.getItem(CONFIG.nameDisplay.storageKey);
    if (!raw) return settings;
    const saved = JSON.parse(raw) as Record<string, unknown>;
    if (saved && typeof saved === 'object') {
      if (isNameLang(saved.nameLanguage)) settings.nameLanguage = saved.nameLanguage;
      if (typeof saved.showFamilyName === 'boolean') settings.showFamilyName = saved.showFamilyName;
    }
  } catch {
    // localStorage 不可用或内容损坏时使用默认值
  }
  return settings;
}

/** 当前生效的全局 UI 设置（单一来源）。 */
export function getUiSettings(): UiSettings {
  return uiSettings;
}

/** 保存并广播变更，调用方无需自行派发事件。 */
export function saveUiSettings(settings: UiSettings): void {
  uiSettings = { ...settings };
  try {
    localStorage.setItem(CONFIG.nameDisplay.storageKey, JSON.stringify(uiSettings));
  } catch {
    // localStorage 不可用时仅本次生效
  }
  window.dispatchEvent(new Event(UI_SETTINGS_CHANGED_EVENT));
}
