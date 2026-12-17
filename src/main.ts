import './styles/tokens.css';
import './styles/base.css';
import './styles/buttons.css';
import './styles/components.css';
import './styles/start.css';

import { BAClickFX } from 'ba-click-fx';
import { CLICK_FX_CONFIG, CONFIG } from './config';
import { isStateSnapshot, Picker } from './core/picker';
import {
    modeToSplitSkins,
    parseRoute,
    routeToHash,
    splitSkinsToMode,
    type PageRoute
} from './core/route';
import { buildShareUrl, parseShareQuery } from './core/share';
import {
    dataFingerprint,
    encodeDebugFavorites,
    encodeDebugSave,
    parseDebugFile,
    type DebugFavoritesFile
} from './core/serialize';
import type { BaItem, BaSettings, PickerStateSnapshot, SplitMode } from './core/types';
import {
    applyDisplayName,
    fetchJson,
    matchesBaScope,
    toItems,
    toSchoolGroups,
    type School,
    type SchoolGroups,
    type Student
} from './data/ba';
import { setupAboutDialog } from './ui/aboutDialog';
import { createDialog } from './ui/dialog';
import { ResultPage } from './ui/resultPage';
import { PickerView } from './ui/pickerView';
import { setupSettingsDialog } from './ui/settingsDialog';
import { createStartScreen, type SaveSummary, type StartResult } from './ui/startScreen';
import { getUiSettings, UI_SETTINGS_CHANGED_EVENT } from './ui/uiSettings';

// 蔚蓝档案点击特效：暂无设置页，直接使用默认配置
if (CLICK_FX_CONFIG.enabled) {
    new BAClickFX({
        themeColor: CLICK_FX_CONFIG.themeColor,
        clickEnabled: CLICK_FX_CONFIG.clickEnabled,
        trailEnabled: CLICK_FX_CONFIG.trailEnabled,
        trailAlways: CLICK_FX_CONFIG.trailAlways,
        opacity: CLICK_FX_CONFIG.opacity,
        scale: CLICK_FX_CONFIG.scale
    });
}

function byId<T extends HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) throw new Error(`缺少页面元素 #${id}`);
    return element as T;
}

/** 皮肤拆分模式使用独立存档，避免两种模式的进度互相干扰。 */
function storageKey(splitSkins: boolean): string {
    return splitSkins ? `${CONFIG.localStorageKey}:skins` : CONFIG.localStorageKey;
}

/** 调试面板：?debug=1 时导入/导出存档或简易榜单，便于复现测试现场。 */
function setupDebugTools(
    getSplitSkins: () => boolean,
    fingerprint: string,
    onOpenFavorites: (file: DebugFavoritesFile) => void
): void {
    const debugEnabled = new URLSearchParams(location.search).get(CONFIG.debug.queryParam) === '1';
    if (!debugEnabled) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ba-btn ba-btn--ghost debug-tools';
    button.textContent = '调试存档';
    document.body.append(button);

    const textarea = document.createElement('textarea');
    textarea.className = 'debug-textarea';
    textarea.spellcheck = false;
    textarea.placeholder = '点击导出按钮生成内容，或粘贴存档后导入';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'application/json,.json';
    fileInput.hidden = true;
    fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (file) textarea.value = await file.text();
    });

    const hint = document.createElement('p');
    hint.textContent =
        '完整存档会写入 localStorage 并刷新\n简易榜单只含收藏顺序与设置，直接在结果页显示。';
    const content = document.createElement('div');
    content.append(hint, textarea, fileInput);

    let dialog: ReturnType<typeof createDialog> | null = null;
    dialog = createDialog({
        title: '调试存档',
        content,
        actions: [
            {
                label: '导出完整存档',
                close: false,
                onClick: () => {
                    const mode = getSplitSkins();
                    try {
                        const raw = localStorage.getItem(storageKey(mode));
                        textarea.value = raw
                            ? encodeDebugSave(JSON.parse(raw), mode, fingerprint)
                            : '当前模式没有存档';
                    } catch {
                        textarea.value = '当前存档不是合法的 JSON';
                    }
                }
            },
            {
                label: '导出简易榜单',
                close: false,
                onClick: () => {
                    const mode = getSplitSkins();
                    try {
                        const raw = localStorage.getItem(storageKey(mode));
                        if (!raw) {
                            textarea.value = '当前模式没有存档';
                            return;
                        }
                        const save = JSON.parse(raw) as { favorites?: unknown; settings?: unknown };
                        const favorites = Array.isArray(save.favorites)
                            ? save.favorites.filter((id): id is string => typeof id === 'string')
                            : [];
                        textarea.value = encodeDebugFavorites(favorites, save.settings ?? {}, mode, fingerprint);
                    } catch {
                        textarea.value = '当前存档不是合法的 JSON';
                    }
                }
            },
            { label: '选择文件', variant: 'gray', close: false, onClick: () => fileInput.click() },
            {
                label: '复制',
                variant: 'gray',
                close: false,
                onClick: () => {
                    void navigator.clipboard?.writeText(textarea.value);
                }
            },
            {
                label: '导入',
                close: false,
                onClick: () => {
                    try {
                        const { file, dataMismatch } = parseDebugFile(textarea.value, fingerprint, isStateSnapshot);
                        if (dataMismatch && !confirm('数据指纹与当前数据不一致，部分角色可能被丢弃。继续？')) {
                            return;
                        }
                        if (file.kind === 'favorites') {
                            onOpenFavorites(file);
                            dialog?.close();
                            return;
                        }
                        if (
                            file.splitSkins !== getSplitSkins() &&
                            !confirm(`这是${file.splitSkins ? '皮肤拆分' : '普通'}模式的存档，将写入该模式。继续？`)
                        ) {
                            return;
                        }
                        localStorage.setItem(storageKey(file.splitSkins), JSON.stringify(file.save));
                        location.reload();
                    } catch (err) {
                        alert(`导入失败：${err instanceof Error ? err.message : String(err)}`);
                    }
                }
            },
            { label: '关闭', variant: 'ghost' }
        ]
    });
    button.addEventListener('click', () => dialog.open());
}

interface SavedStateLike {
    eliminated?: unknown;
    favorites?: unknown;
    current?: unknown;
    survived?: unknown;
    evaluating?: unknown;
    settings?: Record<string, unknown>;
    /** 最近一次写入存档的时间戳；旧存档可能没有。 */
    savedAt?: unknown;
}

function readSavedState(splitSkins: boolean): SavedStateLike | null {
    try {
        const raw = localStorage.getItem(storageKey(splitSkins));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as unknown;
        return parsed && typeof parsed === 'object' ? (parsed as SavedStateLike) : null;
    } catch {
        return null;
    }
}

function clearSavedState(splitSkins: boolean): void {
    try {
        localStorage.removeItem(storageKey(splitSkins));
    } catch {
        // localStorage 不可用时忽略
    }
}

/** 由数据中的 replaces 生成旧 item id 到新 id 的映射（数据重组后使用）。 */
function buildItemIdMigrations(students: Student[]): Record<string, string> {
    const migrations: Record<string, string> = {};
    for (const student of students) {
        for (const oldId of student.replaces ?? []) {
            migrations[`s${oldId}`] = `s${student.id}`;
        }
    }
    return migrations;
}

/** 把旧存档中的 item id 按映射迁移到新 id。 */
function migrateItemIds(
    state: PickerStateSnapshot<BaSettings>,
    migrations: Record<string, string>
): PickerStateSnapshot<BaSettings> {
    const migrate = (id: string): string => migrations[id] ?? id;
    const migrateList = (ids: string[]): string[] => ids.map(migrate);
    return {
        ...state,
        eliminated: state.eliminated.map(entry => ({ id: migrate(entry.id), eliminatedBy: migrateList(entry.eliminatedBy) })),
        survived: migrateList(state.survived),
        current: migrateList(state.current),
        evaluating: migrateList(state.evaluating),
        favorites: migrateList(state.favorites)
    };
}

/** 默认设置叠加指定模式下已保存的设置。 */
function initialSettings(splitSkins: boolean): BaSettings {
    const saved = (readSavedState(splitSkins)?.settings ?? {}) as Partial<BaSettings>;
    const defaults = CONFIG.defaultSettings;
    return {
        minBatchSize: saved.minBatchSize ?? defaults.minBatchSize,
        maxBatchSize: saved.maxBatchSize ?? defaults.maxBatchSize,
        splitSkins,
        includeStudents: saved.includeStudents ?? defaults.includeStudents,
        includeNpcs: saved.includeNpcs ?? defaults.includeNpcs,
        includeNpcStudents: saved.includeNpcStudents ?? defaults.includeNpcStudents,
        includeMobs: saved.includeMobs ?? defaults.includeMobs,
        includeOthers: saved.includeOthers ?? defaults.includeOthers,
        includeNameOnly: saved.includeNameOnly ?? defaults.includeNameOnly,
        studentSchools: [...(saved.studentSchools ?? defaults.studentSchools)],
        npcSchools: [...(saved.npcSchools ?? defaults.npcSchools)],
        serverScope: saved.serverScope ?? defaults.serverScope,
        // 旧存档里的 0 表示“自动”，现在统一视为默认上限
        batchSize: saved.batchSize || defaults.batchSize,
        fixedBatchSize: saved.fixedBatchSize ?? defaults.fixedBatchSize
    };
}

const SERVER_SCOPE_LABELS: Record<BaSettings['serverScope'], string> = {
    all: '不限',
    jp: '仅日服',
    global: '仅国际服',
    cn: '仅国服'
};

/** 把设置压缩成一行存档摘要，用于开始页的存档卡片。 */
function describeSettings(settings: BaSettings): string {
    const scope = (enabled: boolean, ids: number[], label: string): string => {
        if (!enabled) return `不含${label}`;
        return ids.length === 0 ? `${label}全部` : `${label} ${ids.length} 所`;
    };
    const cap = settings.batchSize > 0 ? settings.batchSize : settings.maxBatchSize || 20;
    return [
        SERVER_SCOPE_LABELS[settings.serverScope],
        scope(settings.includeStudents, settings.studentSchools, '学生'),
        scope(settings.includeNpcs, settings.npcSchools, 'NPC'),
        settings.includeNpcs && !settings.includeNpcStudents ? '不含NPC学生' : '',
        settings.includeMobs ? '含杂鱼' : '',
        settings.includeOthers ? '含其他' : '',
        settings.includeNameOnly ? '含只有名字' : '',
        settings.fixedBatchSize ? `每批固定 ${cap} 张` : `每批上限 ${cap}`
    ].filter(Boolean).join(' · ');
}

/** 距今多久；超过一周直接显示日期。 */
function formatRelativeTime(timestamp: number): string {
    const diff = Math.max(0, Date.now() - timestamp);
    const minute = 60_000;
    const hour = 60 * minute;
    const day = 24 * hour;
    if (diff < minute) return '刚刚';
    if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
    if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
    if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;
    return new Date(timestamp).toLocaleDateString('zh-CN');
}

function getSaveSummary(splitSkins: boolean): SaveSummary | null {
    const saved = readSavedState(splitSkins);
    if (!saved) return null;

    const count = (value: unknown): number => (Array.isArray(value) ? value.length : 0);
    const favorites = count(saved.favorites);
    const survived = count(saved.survived);
    const eliminated = count(saved.eliminated);

    // 只是打开过选择页、还没做任何取舍时不提示继续
    if (favorites === 0 && survived === 0 && eliminated === 0) return null;

    const settings = initialSettings(splitSkins);
    return {
        splitSkins,
        favorites,
        remaining: count(saved.current) + survived + count(saved.evaluating),
        eliminated,
        configText: describeSettings(settings),
        savedAtText: typeof saved.savedAt === 'number' ? formatRelativeTime(saved.savedAt) : '',
        settings
    };
}

/** 当前窗口下候选网格能排下的列数，用于让批次铺满整行。 */
function getColumnCount(): number {
    // 数值与 base.css 的 .app 宽度上限、body/.layout 内边距和瓦片尺寸保持一致
    const viewport = window.innerWidth;
    const compact = viewport <= 600;
    const tileWidth = compact ? 96 : 120;
    const gap = 14;
    // clientWidth 不含滚动条，避免出现滚动条时少算一列
    const appWidth = Math.min(1240, document.documentElement.clientWidth - (compact ? 16 : 30));
    const contentWidth = appWidth - (compact ? 28 : 48);
    return Math.max(1, Math.floor((contentWidth + gap) / (tileWidth + gap)));
}

/**
 * 每批数量：固定模式直接取设置值，否则随剩余人数收缩并以设置为上限；
 * 自动模式在够一行时向下取整到整行，避免 9+1 这类短行。
 */
function getBatchSize(currentSize: number, settings: BaSettings): number {
    const minSize = settings.minBatchSize || 2;
    const cap = settings.batchSize > 0 ? settings.batchSize : settings.maxBatchSize || 20;
    if (settings.fixedBatchSize) return Math.max(minSize, cap);

    let size = Math.max(minSize, Math.min(cap, Math.ceil(currentSize / CONFIG.batchDivisor)));
    const columns = getColumnCount();
    if (size >= columns) size = Math.floor(size / columns) * columns;
    return Math.max(minSize, size);
}

async function boot(): Promise<void> {
    const loading = byId('loading');
    const error = byId('error');

    try {
        const [students, schools] = await Promise.all([
            fetchJson<Student[]>(CONFIG.studentsUrl),
            fetchJson<School[]>(CONFIG.schoolsUrl).catch(() => [] as School[])
        ]);
        const itemIdMigrations = buildItemIdMigrations(students);

        function buildScope(splitSkins: boolean): { items: BaItem[]; groups: SchoolGroups } {
            const items = toItems(students, schools, splitSkins, getUiSettings());
            return { items, groups: toSchoolGroups(items, schools) };
        }

        const initialRoute = parseRoute(location.hash);
        /** 清掉 hash 的当前地址；保留 search 中的调试参数。 */
        const cleanUrl = (): string => `${location.pathname}${location.search}`;

        const resultElements = (pickerScreen: HTMLElement) => ({
            screen: byId('resultScreen'),
            pickerScreen,
            grid: byId('resultGrid'),
            count: byId('resultCount'),
            title: byId('resultTitle'),
            notice: byId('resultNotice'),
            shareBtn: byId<HTMLButtonElement>('shareResultBtn'),
            backBtn: byId<HTMLButtonElement>('backToPickerBtn'),
            profile: byId('preferenceProfile')
        });

        function showShareError(message: string): void {
            loading.hidden = true;
            error.hidden = false;
            error.textContent = '';
            const text = document.createElement('p');
            text.textContent = `分享链接无法打开：${message}`;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'ba-btn ba-btn--accent';
            button.textContent = '开始排序';
            button.addEventListener('click', () => location.replace(cleanUrl()));
            error.append(text, button);
        }

        function openSharePage(query: string): void {
            const parsed = parseShareQuery(query);
            if (!parsed.ok) {
                showShareError(parsed.message);
                return;
            }
            const { splitSkins, favoriteIds, settings, omitted, invalid } = parsed.data;
            const { items: allItems } = buildScope(splitSkins);
            // 普通模式复用旧 id 迁移，皮肤拆分模式暂无迁移
            const migrations: Record<string, string> = splitSkins ? {} : itemIdMigrations;
            const migratedIds: string[] = [];
            const seen = new Set<string>();
            for (const id of favoriteIds) {
                const mapped = migrations[id] ?? id;
                if (seen.has(mapped)) continue;
                seen.add(mapped);
                migratedIds.push(mapped);
            }
            const itemMap = new Map(allItems.map(item => [item.id, item]));
            const favorites: BaItem[] = [];
            let missing = 0;
            for (const id of migratedIds) {
                const item = itemMap.get(id);
                if (item) favorites.push(item);
                else missing++;
            }
            if (favorites.length === 0) {
                showShareError('链接中的角色均不在当前数据中');
                return;
            }

            const roster = allItems.filter(item => matchesBaScope(item, settings));
            const notices: string[] = [];
            if (missing > 0) notices.push(`有 ${missing} 位角色在当前数据中找不到，已跳过`);
            if (omitted > 0) notices.push(`仅展示前 ${CONFIG.share.maxItems} 名`);
            if (invalid > 0) notices.push(`有 ${invalid} 个无效条目已忽略`);

            const elements = resultElements(byId('pickerScreen'));
            elements.backBtn.classList.remove('ba-btn--gray');
            elements.backBtn.classList.add('ba-btn--yellow');
            const result = new ResultPage(
                elements,
                () => location.replace(cleanUrl()),
                '给我也整一个！'
            );
            byId('startScreen').hidden = true;
            byId('pickerScreen').hidden = true;
            result.open(favorites, roster, { title: '分享的排行', notice: notices.join('；') });
            document.title = '分享的排行 · BA Favorites';
            loading.hidden = true;
        }

        // 分享页只读：优先于调试预览与本地路由，不创建开始页和 Picker，不读写排序存档
        if (initialRoute.name === 'share') {
            openSharePage(initialRoute.query);
            return;
        }

        const routeMode = initialRoute.name === 'pick' || initialRoute.name === 'result'
            ? initialRoute.mode
            : null;
        const canRestoreFromRoute = routeMode !== null && getSaveSummary(modeToSplitSkins(routeMode)) !== null;
        // 直接打开选择页/结果页时开始页表单跟随 URL 模式；其余情况沿用原有规则
        const initialSplitSkins = canRestoreFromRoute && routeMode !== null
            ? modeToSplitSkins(routeMode)
            : !readSavedState(false) && Boolean(readSavedState(true));

        interface PickerSession {
            picker: Picker<BaItem, BaSettings>;
            view: PickerView;
            resultPage: ResultPage;
            mode: SplitMode;
            /** 当前设置下与候选池同源的全体角色，用作结果页统计基准。 */
            getRoster: () => BaItem[];
        }
        let session: PickerSession | null = null;
        /** 当前已应用的 hash，用于 popstate / hashchange 去重。 */
        let appliedHash = location.hash;

        function showStart(): void {
            byId('pickerScreen').hidden = true;
            byId('resultScreen').hidden = true;
            startScreen.show();
            document.title = 'BA Favorites';
        }

        function replaceStart(): void {
            history.replaceState(null, '', `${cleanUrl()}#/`);
            appliedHash = location.hash;
            showStart();
        }

        function navigate(route: PageRoute, options: { replace?: boolean } = {}): void {
            const hash = routeToHash(route);
            if (options.replace) history.replaceState(null, '', `${cleanUrl()}${hash}`);
            else history.pushState(null, '', `${cleanUrl()}${hash}`);
            appliedHash = hash;
            applyRoute(route);
        }

        function createPickerSession(result: StartResult): void {
            const { items } = buildScope(result.splitSkins);
            if (result.mode === 'fresh') clearSavedState(result.splitSkins);

            // 存档额外记录写入时间，供开始页显示“上次进度”有多久
            const key = storageKey(result.splitSkins);
            const picker = new Picker<BaItem, BaSettings>({
                items,
                localStorageKey: key,
                historyLength: CONFIG.historyLength,
                defaultSettings: result.settings,
                getBatchSize,
                shouldIncludeItem: matchesBaScope,
                modifyState: (state) => migrateItemIds(state, itemIdMigrations),
                saveState: (state) => {
                    try {
                        localStorage.setItem(key, JSON.stringify({ ...state, savedAt: Date.now() }));
                    } catch {
                        // localStorage 不可用时忽略
                    }
                }
            });

            // 继续上次时按开始页传入的存档配置恢复，避免表单修改改变已有进度
            if (result.mode === 'continue') picker.setSettings(result.settings);

            const mode = splitSkinsToMode(result.splitSkins);
            const resultPage = new ResultPage(
                resultElements(byId('pickerScreen')),
                () => navigate({ name: 'pick', mode }, { replace: true }),
                '返回排序',
                {
                    onShare: (shareItems) => buildShareUrl(
                        shareItems.map(item => item.id),
                        picker.getSettings(),
                        mode,
                        location.href
                    )
                }
            );

            const getRoster = (): BaItem[] => items.filter(item => matchesBaScope(item, picker.getSettings()));
            const view = new PickerView(picker, {
                evaluating: byId('evaluating'),
                favorites: byId('favorites'),
                favoritesMeta: byId('favoritesMeta'),
                toggleFavoritesBtn: byId<HTMLButtonElement>('toggleFavoritesBtn'),
                resultBtn: byId<HTMLButtonElement>('resultBtn'),
                pickBtn: byId<HTMLButtonElement>('pickBtn'),
                passBtn: byId<HTMLButtonElement>('passBtn'),
                undoBtn: byId<HTMLButtonElement>('undoBtn'),
                redoBtn: byId<HTMLButtonElement>('redoBtn'),
                progressFill: byId('progressFill'),
                progressText: byId('progressText'),
                nextBatchSize: byId<HTMLSelectElement>('nextBatchSize'),
                statRemaining: byId('statRemaining')
            }, () => navigate({ name: 'result', mode }));

            // 名称显示设置变更后只重算展示名并重绘，排序进度不受影响
            window.addEventListener(UI_SETTINGS_CHANGED_EVENT, () => {
                const nameSettings = getUiSettings();
                for (const item of items) applyDisplayName(item, nameSettings);
                view.update();
            });

            byId<HTMLButtonElement>('resetBtn').addEventListener('click', () => {
                if (!confirm('确定要清空所有进度并重新开始吗？')) return;
                picker.reset();
                view.update();
            });

            // 配置集中在开始页，返回时清掉 hash 整页重载，保证表单与存档摘要最新
            byId<HTMLButtonElement>('backBtn').addEventListener('click', () => location.replace(cleanUrl()));

            session = { picker, view, resultPage, mode, getRoster };
        }

        function restoreSession(mode: SplitMode): boolean {
            const splitSkins = modeToSplitSkins(mode);
            if (!getSaveSummary(splitSkins)) return false;
            // 直接打开页面时没有开始页表单，按存档内设置以“继续上次”的方式恢复
            createPickerSession({
                splitSkins,
                settings: initialSettings(splitSkins),
                mode: 'continue'
            });
            return session !== null;
        }

        function applyRoute(route: PageRoute): void {
            if (route.name === 'start') {
                // 已经离开开始页时后退到开始页直接重载，避免重复创建实例与存档摘要过期
                if (session) {
                    location.replace(cleanUrl());
                    return;
                }
                showStart();
                return;
            }

            if (route.name === 'pick' || route.name === 'result') {
                // 普通模式与皮肤拆分模式的 picker 实例互不通用，切换 mode 时整页重载到目标路由
                if (session && session.mode !== route.mode) {
                    history.replaceState(null, '', `${cleanUrl()}${routeToHash(route)}`);
                    location.reload();
                    return;
                }
                if (!session && !restoreSession(route.mode)) {
                    replaceStart();
                    return;
                }
                const active = session;
                if (!active) {
                    replaceStart();
                    return;
                }

                if (route.name === 'pick') {
                    active.resultPage.hide();
                    startScreen.hide();
                    byId('pickerScreen').hidden = false;
                    active.view.update();
                    document.title = '排序中 · BA Favorites';
                    window.scrollTo({ top: 0 });
                    return;
                }

                const favorites = active.picker.getFavorites();
                if (favorites.length === 0) {
                    navigate({ name: 'pick', mode: route.mode }, { replace: true });
                    return;
                }
                startScreen.hide();
                active.resultPage.open(favorites, active.getRoster());
                document.title = '我的最爱 · BA Favorites';
                return;
            }

            // 分享页尚未接入，非法路由也先回退开始页
            replaceStart();
        }

        function syncFromLocation(): void {
            if (location.hash === appliedHash) return;
            appliedHash = location.hash;
            const route = parseRoute(location.hash);
            if (route.name === 'unknown') {
                replaceStart();
                return;
            }
            if (route.name === 'share') {
                // 分享页使用独立的只读启动流程，运行中进入时整页重载
                location.reload();
                return;
            }
            applyRoute(route);
        }

        const startScreen = createStartScreen(byId('startScreen'), {
            buildScope,
            // 只有皮肤模式存在存档时，默认进入皮肤模式
            initialSplitSkins,
            initialSettings,
            getSaveSummary,
            onDeleteSave: (splitSkins) => clearSavedState(splitSkins),
            onStart: (result) => {
                createPickerSession(result);
                navigate({ name: 'pick', mode: splitSkinsToMode(result.splitSkins) });
            }
        });

        // 简易榜单导入：未出现在榜单里的角色视为已淘汰，写入存档后直接展示结果页
        const openDebugFavorites = (file: DebugFavoritesFile): void => {
            const { items } = buildScope(file.splitSkins);
            const settings: BaSettings = {
                ...CONFIG.defaultSettings,
                ...(file.settings as Partial<BaSettings>)
            };
            const roster = items.filter(item => matchesBaScope(item, settings));
            const rosterMap = new Map(roster.map(item => [item.id, item]));
            const favorites = file.favorites
                .map(id => rosterMap.get(id))
                .filter((item): item is BaItem => item !== undefined);
            if (favorites.length === 0) {
                throw new Error('榜单为空，或收藏的角色不在当前数据中');
            }

            const favoriteIds = new Set(favorites.map(item => item.id));
            const snapshot: PickerStateSnapshot<BaSettings> = {
                eliminated: roster
                    .filter(item => !favoriteIds.has(item.id))
                    .map(item => ({ id: item.id, eliminatedBy: [] })),
                survived: [],
                current: [],
                evaluating: [],
                favorites: favorites.map(item => item.id),
                cycleTotal: favorites.length,
                settings
            };
            localStorage.setItem(
                storageKey(file.splitSkins),
                JSON.stringify({ ...snapshot, savedAt: Date.now() })
            );

            let result: ResultPage;
            result = new ResultPage(
                resultElements(byId('startScreen')),
                () => {
                    result.hide();
                    startScreen.show();
                    document.title = 'BA Favorites';
                },
                '返回设置'
            );
            startScreen.hide();
            byId('pickerScreen').hidden = true;
            // 调试榜单不参与本地页面路由
            history.replaceState(null, '', cleanUrl());
            appliedHash = location.hash;
            result.open(favorites, roster);
        };

        setupDebugTools(() => startScreen.getSplitSkins(), dataFingerprint(students), openDebugFavorites);

        // 调试预览：?debug_preview=9 直接展示等距抽样的结果页，不创建 picker，也不读写存档
        const previewCount = Math.floor(Number(new URLSearchParams(location.search).get('debug_preview')));
        if (Number.isFinite(previewCount) && previewCount > 0) {
            const { items: allItems } = buildScope(false);
            const count = Math.min(previewCount, allItems.length);
            if (count > 0) {
                const step = allItems.length / count;
                const sample = Array.from({ length: count }, (_, index) => allItems[Math.floor(index * step)]);

                let preview: ResultPage;
                preview = new ResultPage(
                    resultElements(byId('startScreen')),
                    () => {
                        preview.hide();
                        startScreen.show();
                        document.title = 'BA Favorites';
                    },
                    '返回设置'
                );

                startScreen.hide();
                // 调试预览不参与本地路由，清掉 hash 避免刷新进入错误页面
                history.replaceState(null, '', cleanUrl());
                appliedHash = location.hash;
                // 基准与正常路径一致：抽样作为榜单，全量作为 roster
                preview.open(sample, allItems);
                loading.hidden = true;
                return;
            }
        }

        if (initialRoute.name === 'pick' || initialRoute.name === 'result') {
            if (restoreSession(initialRoute.mode)) {
                applyRoute(initialRoute);
            } else {
                replaceStart();
            }
        } else {
            // #/start 与非法 hash 规范化为 #/
            if (initialRoute.name === 'unknown' || location.hash === '#/start') {
                history.replaceState(null, '', `${cleanUrl()}#/`);
                appliedHash = location.hash;
            }
            showStart();
        }
        loading.hidden = true;

        window.addEventListener('popstate', syncFromLocation);
        window.addEventListener('hashchange', syncFromLocation);
    } catch (err) {
        console.error(err);
        loading.hidden = true;
        error.hidden = false;
        error.textContent = `数据加载失败：${err instanceof Error ? err.message : String(err)}`;
    }
}

setupAboutDialog();
setupSettingsDialog();
void boot();
