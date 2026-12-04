import { CONFIG } from '../config';
import type { NameLang } from '../core/types';
import { createDialog } from './dialog';
import { getUiSettings, saveUiSettings } from './uiSettings';

/** 一行「标签 + 控件」的设置卡片。 */
function createRow(label: string, control: HTMLElement, hint?: string): HTMLLabelElement {
  const row = document.createElement('label');
  row.className = 'settings-item';
  if (hint) row.title = hint;
  const text = document.createElement('span');
  text.textContent = label;
  row.append(text, control);
  return row;
}

/** 启用 / 禁用双段开关，斜切造型与上游设置面板一致。 */
function createToggle(): { element: HTMLElement; input: HTMLInputElement } {
  const wrapper = document.createElement('span');
  wrapper.className = 'seg-toggle';

  const input = document.createElement('input');
  input.type = 'checkbox';

  const off = document.createElement('span');
  off.className = 'seg seg-off';
  off.textContent = '禁用';

  const on = document.createElement('span');
  on.className = 'seg seg-on';
  on.textContent = '启用';

  wrapper.append(input, off, on);
  return { element: wrapper, input };
}

/** 名称语言下拉，复用开始页的斜切 select 外观。 */
function createLangSelect(): { shell: HTMLElement; select: HTMLSelectElement } {
  const shell = document.createElement('span');
  shell.className = 'select-shell settings-select';
  const select = document.createElement('select');
  for (const { code, label } of CONFIG.nameDisplay.languages) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = label;
    select.append(option);
  }
  shell.append(select);
  return { shell, select };
}

/** 初始化显示设置弹窗，并绑定所有 [data-open-settings] 入口。 */
export function setupSettingsDialog(): void {
  const { shell: langShell, select: langSelect } = createLangSelect();
  langSelect.addEventListener('change', () => {
    saveUiSettings({ ...getUiSettings(), nameLanguage: langSelect.value as NameLang });
  });

  const familyToggle = createToggle();
  familyToggle.input.addEventListener('change', () => {
    saveUiSettings({ ...getUiSettings(), showFamilyName: familyToggle.input.checked });
  });

  const pane = document.createElement('div');
  pane.className = 'settings-pane';
  pane.append(
    createRow('名称语言', langShell, '角色姓名与皮肤按所选语言显示，缺失时回退 KivoWiki'),
    createRow('显示姓氏', familyToggle.element, '关闭后只显示名字，名缺失时回退姓氏')
  );

  const sync = () => {
    const settings = getUiSettings();
    langSelect.value = settings.nameLanguage;
    familyToggle.input.checked = settings.showFamilyName;
  };

  const dialog = createDialog({
    title: '显示设置',
    content: pane,
    actions: [
      {
        label: '恢复默认',
        variant: 'gray',
        close: false,
        onClick: () => {
          saveUiSettings({ ...CONFIG.nameDisplay.defaultSettings });
          sync();
        }
      }
    ]
  });

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-open-settings]')) {
    btn.addEventListener('click', () => {
      sync();
      dialog.open();
    });
  }
}
