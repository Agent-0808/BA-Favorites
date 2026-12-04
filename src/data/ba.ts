import { CONFIG } from '../config';
import type { BaItem, BaNameParts, BaSettings, NameLang, UiSettings } from '../core/types';
import { formatFullName } from './nameFormat';

/** students.json 中的页面（皮肤/形态）条目。 */
export interface StudentPage {
  page_id: number;
  skin: string;
  skin_jp?: string;
  skin_kr?: string;
  skin_en?: string;
  skin_tw?: string;
  skin_cn?: string;
  avatar: string;
  is_install: boolean;
  is_install_cn: boolean;
  is_install_global: boolean;
  rarity: number;
  limited: boolean;
  /** 形态自身档案，哨兵值已在构建阶段清洗为 null。 */
  age?: number | null;
  height?: number | null;
  body_shape?: string | null;
}

/** students.json 中的角色条目。 */
export interface Student {
  id: number;
  family_name?: string;
  given_name?: string;
  family_name_jp?: string;
  given_name_jp?: string;
  family_name_kr?: string;
  given_name_kr?: string;
  family_name_en?: string;
  given_name_en?: string;
  family_name_tw?: string;
  given_name_tw?: string;
  family_name_cn?: string;
  given_name_cn?: string;
  school_id: number;
  is_npc: boolean;
  /** 角色分类：normal 常规、mob 杂鱼酱、other 机器人 / Boss 等、nameonly 只有名字。 */
  tier?: 'normal' | 'mob' | 'other' | 'nameonly';
  age?: number | null;
  height?: number | null;
  body_shape?: string | null;
  /** 本虚拟角色取代的旧角色 id（页面已全部移入本角色），用于旧存档迁移。 */
  replaces?: number[];
  pages: StudentPage[];
}

/** schools.json 条目（只使用本项目需要的字段）。 */
export interface School {
  id: number;
  name: string;
  name_cn?: string;
  logo?: string;
}

export interface SchoolOption {
  id: number;
  name: string;
  logo: string;
}

/** 按角色类别分组的学校选项。 */
export interface SchoolGroups {
  students: SchoolOption[];
  npcs: SchoolOption[];
}

/** 页面级展示状态。 */
interface PageFlags {
  rarity: number;
  limited: boolean;
  isInstallCn: boolean;
  isInstallJp: boolean;
  isInstallGlobal: boolean;
}

/** 补全协议相对 URL（数据中的头像/徽标形如 //static.kivo.wiki/...）。 */
function absoluteUrl(url: string | undefined): string {
  if (!url) return '';
  return url.startsWith('//') ? `https:${url}` : url;
}

/** 支持的全部名称语言，顺序与设置弹窗无关，只用于遍历。 */
const NAME_LANGS: NameLang[] = ['kivo', 'jp', 'en', 'kr', 'tw', 'cn'];

/** 各语言在数据中的字段后缀；KivoWiki 使用无后缀字段。 */
const NAME_SUFFIX: Record<NameLang, string> = {
  kivo: '',
  jp: '_jp',
  kr: '_kr',
  en: '_en',
  tw: '_tw',
  cn: '_cn'
};

/** 读取学生某个语言的姓或名，缺失时返回空串。 */
function studentName(student: Student, base: 'family_name' | 'given_name', lang: NameLang): string {
  const value = student[`${base}${NAME_SUFFIX[lang]}` as keyof Student];
  return typeof value === 'string' ? value : '';
}

/** 读取形态某个语言的皮肤名，缺失时返回空串。 */
function pageSkin(page: StudentPage, lang: NameLang): string {
  const value = page[`skin${NAME_SUFFIX[lang]}` as keyof StudentPage];
  return typeof value === 'string' ? value : '';
}

/** 收集 item 的各语言名称部件，切换显示语言时用它重算名称。 */
function buildNameParts(student: Student, page: StudentPage): BaNameParts {
  const parts: BaNameParts = {
    family: {} as Record<NameLang, string>,
    given: {} as Record<NameLang, string>,
    skin: {} as Record<NameLang, string>
  };
  for (const lang of NAME_LANGS) {
    parts.family[lang] = studentName(student, 'family_name', lang);
    parts.given[lang] = studentName(student, 'given_name', lang);
    parts.skin[lang] = pageSkin(page, lang);
  }
  return parts;
}

/**
 * 按当前显示设置重算 item 的名称字段。
 * 姓与名都缺失时整体回退 KivoWiki；只缺一项时不混用语言，缺的留空。
 * 皮肤名单独回退，目标语言为空则使用 KivoWiki。
 */
export function applyDisplayName(item: BaItem, settings: UiSettings): void {
  const { family, given, skin } = item.nameParts;
  const lang = settings.nameLanguage;
  const useFallback = !family[lang] && !given[lang];
  const nameLang: NameLang = useFallback ? 'kivo' : lang;
  // KivoWiki 本身是中文，拼接格式按 cn 处理；整体回退时也使用中文格式
  const formatLang: NameLang = nameLang === 'kivo' ? 'cn' : nameLang;
  const skinLabel = skin[lang] || skin.kivo;

  item.familyName = family[nameLang];
  item.givenName = given[nameLang];
  item.skinLabel = skinLabel;
  item.name =
    formatFullName(family[nameLang], given[nameLang], skinLabel, formatLang, settings.showFamilyName) ||
    `角色 ${item.studentId}`;
}

/** 取基础形态页（skin 为空且有头像）；否则退化为第一个有头像的页。 */
function pickBasePage(pages: StudentPage[]): StudentPage | null {
  return (
    pages.find(page => !page.skin && page.avatar) ??
    pages.find(page => page.avatar) ??
    null
  );
}

function pageFlags(page: StudentPage): PageFlags {
  return {
    rarity: page.rarity ?? 0,
    limited: Boolean(page.limited),
    isInstallCn: Boolean(page.is_install_cn),
    isInstallJp: Boolean(page.is_install),
    isInstallGlobal: Boolean(page.is_install_global)
  };
}

/** 合并同一角色的所有形态，用于按角色排序。 */
function mergePageFlags(pages: StudentPage[]): PageFlags {
  const flags: PageFlags = {
    rarity: 0,
    limited: false,
    isInstallCn: false,
    isInstallJp: false,
    isInstallGlobal: false
  };
  for (const page of pages) {
    const current = pageFlags(page);
    flags.rarity = Math.max(flags.rarity, current.rarity);
    flags.limited ||= current.limited;
    flags.isInstallCn ||= current.isInstallCn;
    flags.isInstallJp ||= current.isInstallJp;
    flags.isInstallGlobal ||= current.isInstallGlobal;
  }
  return flags;
}

/** 合法区间内的数值；越界、缺失与 0/1 这类哨兵值统一视为无档案。 */
function cleanRange(value: number | null | undefined, [min, max]: [number, number]): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/** 合法体型枚举，其余视为无档案。 */
function cleanShape(value: string | null | undefined): string | null {
  return typeof value === 'string' && CONFIG.preferenceStats.bodyShapes.includes(value) ? value : null;
}

function buildItem(
  student: Student,
  page: StudentPage,
  schoolNames: Map<number, string>,
  id: string,
  nameParts: BaNameParts,
  flags: PageFlags,
  hasCostumes: boolean,
  /** true：使用形态级档案；false：使用角色级聚合档案。 */
  usePageStats: boolean,
  nameSettings: UiSettings
): BaItem {
  const { ageRange, heightRange } = CONFIG.preferenceStats;
  const roleAge = cleanRange(student.age, ageRange);
  const roleHeight = cleanRange(student.height, heightRange);
  const roleBodyShape = cleanShape(student.body_shape);

  // 形态级只取页面自身数据，缺失时留 null，不向角色级借用
  const stats = usePageStats
    ? {
        age: cleanRange(page.age, ageRange),
        height: cleanRange(page.height, heightRange),
        bodyShape: cleanShape(page.body_shape)
      }
    : { age: roleAge, height: roleHeight, bodyShape: roleBodyShape };

  const item: BaItem = {
    id,
    // 名称字段先留空，由 applyDisplayName 按当前设置填充
    name: '',
    nameParts,
    familyName: '',
    givenName: '',
    skinLabel: '',
    image: absoluteUrl(page.avatar),
    schoolId: student.school_id,
    schoolName: schoolNames.get(student.school_id) ?? `学校 ${student.school_id}`,
    ...flags,
    isNpc: Boolean(student.is_npc),
    tier: student.tier ?? 'normal',
    hasCostumes,
    studentId: student.id,
    age: stats.age,
    height: stats.height,
    bodyShape: stats.bodyShape
  };
  applyDisplayName(item, nameSettings);
  return item;
}

/** 把上游角色数据转换为 picker items；splitSkins 为真时每个形态一项。 */
export function toItems(
  students: Student[],
  schools: School[],
  splitSkins = false,
  nameSettings: UiSettings = CONFIG.nameDisplay.defaultSettings
): BaItem[] {
  const schoolNames = new Map(schools.map(school => [school.id, school.name || school.name_cn || `学校 ${school.id}`]));
  const items: BaItem[] = [];

  for (const student of students) {
    const pages = student.pages ?? [];

    if (splitSkins) {
      for (const page of pages) {
        // 没有任何头像的页无法在界面中展示。
        if (!page.avatar) continue;
        const nameParts = buildNameParts(student, page);
        items.push(
          buildItem(
            student,
            page,
            schoolNames,
            `p${page.page_id}`,
            nameParts,
            pageFlags(page),
            Boolean(page.skin),
            true,
            nameSettings
          )
        );
      }
      continue;
    }

    const base = pickBasePage(pages);
    // 没有任何头像的条目无法在界面中展示。
    if (!base) continue;

    const nameParts = buildNameParts(student, base);
    items.push(
      buildItem(
        student,
        base,
        schoolNames,
        `s${student.id}`,
        nameParts,
        mergePageFlags(pages),
        pages.some(page => Boolean(page.skin)),
        false,
        nameSettings
      )
    );
  }

  return items;
}

/** 生成学生 / NPC 两栏的学校选项，只包含各自实际有角色的学校。 */
export function toSchoolGroups(items: BaItem[], schools: School[]): SchoolGroups {
  const schoolMap = new Map(schools.map(school => [school.id, school]));

  function toOptions(isNpc: boolean): SchoolOption[] {
    const usedIds = new Set<number>();
    for (const item of items) {
      if (item.isNpc === isNpc) usedIds.add(item.schoolId);
    }

    return [...usedIds]
      .sort((a, b) => a - b)
      .map(id => {
        const school = schoolMap.get(id);
        return {
          id,
          name: school?.name || school?.name_cn || `学校 ${id}`,
          logo: absoluteUrl(school?.logo)
        };
      });
  }

  return { students: toOptions(false), npcs: toOptions(true) };
}

/** 判断 item 是否落在当前角色范围内（分类开关、学生/NPC 总开关、学校、实装范围）。 */
export function matchesBaScope(item: BaItem, settings: BaSettings): boolean {
  // “只有名字”由独立分类开关控制，不受学生 / NPC 总开关约束
  if (item.tier === 'nameonly' && !settings.includeNameOnly) return false;
  // 杂鱼酱 / 机器人 / Boss 跟随 NPC 总开关，再由各自分类开关控制
  if (item.tier === 'mob' && (!settings.includeNpcs || !settings.includeMobs)) return false;
  if (item.tier === 'other' && (!settings.includeNpcs || !settings.includeOthers)) return false;

  // 总开关只约束常规 tier
  if (item.tier === 'normal') {
    if (item.isNpc) {
      if (!settings.includeNpcs) return false;
      // 常规 NPC学生 可单独关闭
      if (!settings.includeNpcStudents) return false;
    } else if (!settings.includeStudents) {
      return false;
    }
  }

  // 学校过滤对所有 tier 生效，按 is_npc 走对应的学校列表
  const schoolIds = (item.isNpc ? settings.npcSchools : settings.studentSchools) ?? [];
  if (schoolIds.length > 0 && !schoolIds.includes(item.schoolId)) return false;

  switch (settings.serverScope) {
    case 'jp':
      return item.isInstallJp;
    case 'cn':
      return item.isInstallCn;
    case 'global':
      return item.isInstallGlobal;
    default:
      return true;
  }
}

export async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${url}`);
  }
  return response.json() as Promise<T>;
}
