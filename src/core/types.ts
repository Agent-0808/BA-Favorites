/** picker 数据项的最小结构；自定义字段会原样保留。 */
export interface PickerItem {
  id: string;
  name?: string;
  image?: string;
  [key: string]: unknown;
}

/** picker 设置；minBatchSize / maxBatchSize 为内置设置，其余为页面自定义设置。 */
export interface PickerSettings {
  minBatchSize?: number;
  maxBatchSize?: number;
  [key: string]: unknown;
}

export interface EliminatedItem {
  id: string;
  eliminatedBy: string[];
}

/** 可序列化的 picker 状态。 */
export interface PickerStateSnapshot<S extends PickerSettings = PickerSettings> {
  eliminated: EliminatedItem[];
  survived: string[];
  current: string[];
  evaluating: string[];
  favorites: string[];
  /** 本轮（上一个 top 到下一个 top 之间）开始时的候选池大小，用于本轮进度；旧存档可能缺失。 */
  cycleTotal?: number;
  settings: S;
}

export interface PickerOptions<T extends PickerItem = PickerItem, S extends PickerSettings = PickerSettings> {
  items: T[];
  localStorageKey?: string;
  defaultSettings?: Partial<S>;
  historyLength?: number;
  getBatchSize?: (currentSize: number, settings: S) => number;
  shouldIncludeItem?: (item: T, settings: S) => boolean;
  getFilteredItems?: (settings: S) => string[];
  modifyState?: (state: PickerStateSnapshot<S>) => PickerStateSnapshot<S>;
  onLoadState?: (missingItems: string[], extraItems: string[]) => void;
  saveState?: (state: PickerStateSnapshot<S>) => void;
  loadState?: () => PickerStateSnapshot<S> | undefined;
}

/** 角色名称的显示语言；kivo 为 KivoWiki 原始数据。 */
export type NameLang = 'kivo' | 'jp' | 'en' | 'kr' | 'tw' | 'cn';

/** 数据中各语言的名称部件；空串表示该语言缺失。 */
export interface BaNameParts {
  family: Record<NameLang, string>;
  given: Record<NameLang, string>;
  /** 形态（皮肤）名称，按语言拆分。 */
  skin: Record<NameLang, string>;
}

/** 名称显示设置；全局生效，不写入 picker 存档。 */
export interface UiSettings {
  nameLanguage: NameLang;
  showFamilyName: boolean;
}

/** 碧蓝档案角色条目。 */
export interface BaItem extends PickerItem {
  name: string;
  /** 各语言原始名称部件，切换显示语言时重算名称用。 */
  nameParts: BaNameParts;
  /** 拆分后的姓名，便于隐藏姓氏或按语言重排。 */
  familyName: string;
  givenName: string;
  /** 形态标签（皮肤名）；非拆模式为基础页标签，可能为空。 */
  skinLabel: string;
  image: string;
  schoolId: number;
  schoolName: string;
  rarity: number;
  limited: boolean;
  isInstallCn: boolean;
  isInstallJp: boolean;
  isInstallGlobal: boolean;
  isNpc: boolean;
  /** 角色分类：normal 常规、mob 杂鱼酱、other 机器人 / Boss 等、nameonly 只有名字。 */
  tier: 'normal' | 'mob' | 'other' | 'nameonly';
  hasCostumes: boolean;
  /** 所属角色 id：同一角色的多个形态共用，用于统计时按角色去重。 */
  studentId: number;
  /** 当前模式下的档案：拆皮肤模式为形态级，非拆皮肤模式为角色级；无效时为 null。 */
  age: number | null;
  height: number | null;
  bodyShape: string | null;
}

/** 实装范围：不限或只看某个服务器。 */
export type ServerScope = 'all' | 'jp' | 'cn' | 'global';

/** URL 路由中的模式参数：0 普通，1 皮肤拆分。 */
export type SplitMode = '0' | '1';

/** 页面自定义设置。 */
export interface BaSettings extends PickerSettings {
  /** 是否把每个形态（含皮肤）拆成独立 item。 */
  splitSkins: boolean;
  includeStudents: boolean;
  includeNpcs: boolean;
  /** 是否包含常规 NPC学生（is_npc 为 true 且 tier 为 normal）。 */
  includeNpcStudents: boolean;
  /** 是否把 tier 为 mob 的杂鱼酱（路人学生）纳入候选池（需同时开启 NPC 总开关）。 */
  includeMobs: boolean;
  /** 是否把 tier 为 other 的机器人 / Boss 等纳入候选池（需同时开启 NPC 总开关）。 */
  includeOthers: boolean;
  /** 是否把 tier 为 nameonly 的“只有名字”角色纳入候选池（独立于学生 / NPC 总开关）。 */
  includeNameOnly: boolean;
  /** 空数组表示包含该类别全部学校。 */
  studentSchools: number[];
  npcSchools: number[];
  serverScope: ServerScope;
  /** 每批卡片数：自动收缩时作为上限，固定数量时作为实际数量。 */
  batchSize: number;
  /** 是否固定每批数量，不随剩余人数收缩。 */
  fixedBatchSize: boolean;
}
