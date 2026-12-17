import type { BaSettings, NameLang, SplitMode, UiSettings } from './core/types';

/** 底部“我的最爱”的展示配置。 */
export interface FavoritePanelConfig {
  /** 收起时显示的行数。 */
  previewRows: number;
  /** 展开后最多显示的行数，超出则内部滚动。 */
  maxRows: number;
}

/** “结果”页的方格布局配置。 */
export interface ResultConfig {
  /** 卡片宽度的上限。 */
  maxTile: number;
  /** 卡片宽度的下限，低于此值时允许滚动。 */
  minTile: number;
  /** 卡片间距。 */
  gap: number;
  /** 窄屏（≤600px）下的卡片间距。 */
  compactGap: number;
  /** 窄屏（≤600px）下的卡片宽度下限。 */
  compactMinTile: number;
  /** 整体宽高比目标：1 接近正方，越大越横向。 */
  targetRatio: number;
  /** 每空一个卡片位置的扣分权重。 */
  emptyWeight: number;
  /** 超出首屏高度的扣分权重。 */
  overflowWeight: number;
}

/** 结果页「喜好速写」的统计口径配置。 */
export interface PreferenceStatsConfig {
  /** 名次权重衰减系数，w_r = weightDecay^(r-1)，只作用于加权均值。 */
  weightDecay: number;
  /** 合法年龄区间，越界或缺失视为无档案。 */
  ageRange: [number, number];
  /** 合法身高区间，单位 cm，越界或缺失视为无档案。 */
  heightRange: [number, number];
  /** 体型合法枚举与展示顺序。 */
  bodyShapes: string[];
  /** 单个维度展示所需的最小有效样本数，不足时隐藏该维度。 */
  minValidSamples: number;
  /** 身高有效样本达到该数量后改用密度曲线，否则用点阵。 */
  heightCurveMinSamples: number;
  /** 身高密度曲线对 5cm 分箱计数做高斯平滑的带宽，单位 cm；越小越贴合柱形。 */
  heightCurveBandwidth: number;
}

/** 名称单行自适应的字号配置。 */
export interface NameFitConfig {
  /** 自适应字号的硬下限，单位 px；仍放不下时由 CSS 省略号截断。 */
  minFontSize: number;
}

/** 角色名称显示配置。 */
export interface NameDisplayConfig {
  /** 全局 UI 设置的 localStorage key，两种模式共用。 */
  storageKey: string;
  /** 可选名称语言，也是设置弹窗下拉选项的单一来源。 */
  languages: { code: NameLang; label: string }[];
  defaultSettings: UiSettings;
}

/** 调试工具配置。 */
export interface DebugConfig {
  /** 开启调试存档面板的 query 参数；值为 1 时显示。 */
  queryParam: string;
}

/** hash 页面路由配置。 */
export interface RouteConfig {
  /** 各页面的 hash 路径，均以 / 开头。 */
  paths: {
    start: string;
    pick: string;
    result: string;
    share: string;
  };
  /** URL 缺少 mode 时使用的默认模式。 */
  defaultMode: SplitMode;
}

/** 分享结果页配置。 */
export interface ShareConfig {
  /** 分享格式版本，写入 v 参数。 */
  version: number;
  /** 单条分享链接最多包含的角色数。 */
  maxItems: number;
  /** 学校 id 列表最多保留的数量，防止超长参数。 */
  maxSchools: number;
}

export interface AppConfig {
  studentsUrl: string;
  schoolsUrl: string;
  localStorageKey: string;
  historyLength: number;
  /** 开始页与选择页可选的每批数量；自动收缩时作为上限。 */
  batchSizeOptions: number[];
  /** 自动批次按剩余人数的几分之一收缩。 */
  batchDivisor: number;
  favorites: FavoritePanelConfig;
  result: ResultConfig;
  preferenceStats: PreferenceStatsConfig;
  nameDisplay: NameDisplayConfig;
  nameFit: NameFitConfig;
  debug: DebugConfig;
  route: RouteConfig;
  share: ShareConfig;
  defaultSettings: BaSettings;
}

export const CONFIG: AppConfig = {
  studentsUrl: 'data/students.json',
  schoolsUrl: 'data/schools.json',
  localStorageKey: 'ba-favorite-picker-state',
  historyLength: 10,
  batchSizeOptions: [2, 4, 6, 8, 10, 12, 16, 18, 20],
  batchDivisor: 5,
  favorites: {
    previewRows: 2,
    maxRows: 3
  },
  result: {
    maxTile: 140,
    minTile: 100,
    gap: 20,
    compactGap: 12,
    compactMinTile: 96,
    targetRatio: 1.1,
    emptyWeight: 8,
    overflowWeight: 8
  },
  preferenceStats: {
    weightDecay: 0.9,
    ageRange: [10, 30],
    heightRange: [120, 220],
    bodyShapes: ['Small', 'Medium', 'Large'],
    minValidSamples: 5,
    heightCurveMinSamples: 20,
    heightCurveBandwidth: 3
  },
  nameDisplay: {
    storageKey: 'ba-favorite-picker-ui',
    languages: [
      { code: 'kivo', label: 'KivoWiki' },
      { code: 'jp', label: 'JP' },
      { code: 'en', label: 'EN' },
      { code: 'kr', label: 'KR' },
      { code: 'tw', label: 'zhtw' },
      { code: 'cn', label: 'cn' }
    ],
    defaultSettings: {
      nameLanguage: 'kivo',
      showFamilyName: true
    }
  },
  nameFit: {
    minFontSize: 8
  },
  debug: {
    queryParam: 'debug'
  },
  route: {
    paths: {
      start: '/',
      pick: '/pick',
      result: '/result',
      share: '/share'
    },
    defaultMode: '0'
  },
  share: {
    version: 1,
    maxItems: 100,
    maxSchools: 200
  },
  defaultSettings: {
    minBatchSize: 2,
    maxBatchSize: 20,
    splitSkins: false,
    includeStudents: true,
    includeNpcs: true,
    includeNpcStudents: true,
    includeMobs: false,
    includeOthers: false,
    includeNameOnly: false,
    studentSchools: [],
    npcSchools: [],
    serverScope: 'all',
    batchSize: 18,
    fixedBatchSize: false
  }
};

/** 蔚蓝档案点击特效配置（ba-click-fx）；暂无设置页，直接使用这里的默认值。 */
export interface ClickFxConfig {
  enabled: boolean;
  themeColor: string;
  clickEnabled: boolean;
  trailEnabled: boolean;
  /** true：仅移动鼠标也显示拖尾（无需按下）。 */
  trailAlways: boolean;
  /** 整体不透明度 0~1。 */
  opacity: number;
  /** 特效整体缩放。 */
  scale: number;
}

export const CLICK_FX_CONFIG: ClickFxConfig = {
  enabled: true,
  themeColor: '#4ca7ff',
  clickEnabled: true,
  trailEnabled: true,
  trailAlways: false,
  opacity: 0.15,
  scale: 1
};
