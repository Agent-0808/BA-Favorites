import type { PreferenceStatsConfig } from '../config';
import type { BaItem } from '../core/types';

/** 一个参与统计的数值点：名次从 1 开始，越靠前权重越高。 */
export interface NumericSample {
    value: number;
    rank: number;
}

export interface DistributionPoint {
    value: number;
    count: number;
}

/** 单一数值维度（年龄 / 身高）的画像。 */
export interface NumericProfile {
    /** 按名次指数加权的均值。 */
    mean: number;
    /** 当前维度的有效样本数。 */
    validCount: number;
    /** 去重后的角色总数，作为覆盖率分母。 */
    total: number;
    /** 榜单内每张卡等权计一次。 */
    samples: NumericSample[];
    /** 连续整数分布，0 值保留。 */
    distribution: DistributionPoint[];
    /** 同 roster 全体角色的均值，作为基准。 */
    baselineMean: number;
    baselineCount: number;
    baselineMin: number;
    baselineMax: number;
}

/** 体型维度的画像。 */
export interface ShapeProfile {
    validCount: number;
    total: number;
    /** 你的榜单中的占比，0~1。 */
    shares: Record<string, number>;
    /** 同 roster 全体的占比，0~1。 */
    baselineShares: Record<string, number>;
    baselineValidCount: number;
    /** 你的榜单中占比最高的体型。 */
    mostCommon: string;
    /** 相对全体正偏离最大的体型；没有正偏离时为 null。 */
    mostBiased: string | null;
}

export interface PreferenceProfile {
    /** 去重后的角色数。 */
    total: number;
    /** 榜单原始条目数，拆皮肤模式下会大于角色数。 */
    formCount: number;
    age: NumericProfile | null;
    height: NumericProfile | null;
    bodyShape: ShapeProfile | null;
}

/** 名次去重后的角色：同一角色的多个形态共用一票。 */
interface DedupedStudent {
    rank: number;
    items: BaItem[];
}

function isValidNumber(value: number | null, [min, max]: [number, number]): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

/** 按 studentId 去重，保留榜单顺序；名次取该角色最高的名次。 */
function dedupeByStudent(favorites: BaItem[]): DedupedStudent[] {
    const groups = new Map<number, DedupedStudent>();
    for (const item of favorites) {
        const existing = groups.get(item.studentId);
        if (existing) {
            existing.items.push(item);
        } else {
            groups.set(item.studentId, { rank: groups.size + 1, items: [item] });
        }
    }
    return [...groups.values()];
}

/** 取该角色名次最高且该维度合法的形态值；全部形态都缺时回退角色级。 */
function pickNumeric(
    student: DedupedStudent,
    field: 'age' | 'height',
    range: [number, number]
): number | null {
    for (const item of student.items) {
        const value = item[field];
        if (isValidNumber(value, range)) return value;
    }
    const roleField = field === 'age' ? 'roleAge' : 'roleHeight';
    for (const item of student.items) {
        const value = item[roleField];
        if (isValidNumber(value, range)) return value;
    }
    return null;
}

/** 体型同理：按名次找合法形态，最后回退角色级。 */
function pickShape(student: DedupedStudent, shapes: string[]): string | null {
    for (const item of student.items) {
        if (item.bodyShape && shapes.includes(item.bodyShape)) return item.bodyShape;
    }
    for (const item of student.items) {
        if (item.roleBodyShape && shapes.includes(item.roleBodyShape)) return item.roleBodyShape;
    }
    return null;
}

function numericProfile(
    students: DedupedStudent[],
    roster: BaItem[],
    field: 'age' | 'height',
    range: [number, number],
    config: PreferenceStatsConfig
): NumericProfile | null {
    const samples: NumericSample[] = [];
    for (const student of students) {
        const value = pickNumeric(student, field, range);
        if (value !== null) samples.push({ value, rank: student.rank });
    }
    if (samples.length < config.minValidSamples) return null;

    // 均值按名次加权，分布不加权
    const weights = samples.map(sample => Math.pow(config.weightDecay, sample.rank - 1));
    const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
    const mean = samples.reduce((sum, sample, index) => sum + sample.value * weights[index], 0) / weightSum;

    const baselineValues = roster
        .map(item => item[field])
        .filter((value): value is number => isValidNumber(value, range));

    const counts = new Map<number, number>();
    for (const sample of samples) counts.set(sample.value, (counts.get(sample.value) ?? 0) + 1);
    const min = Math.min(...samples.map(sample => sample.value));
    const max = Math.max(...samples.map(sample => sample.value));
    const distribution: DistributionPoint[] = [];
    for (let value = min; value <= max; value++) {
        distribution.push({ value, count: counts.get(value) ?? 0 });
    }

    const baselineMean = baselineValues.length
        ? baselineValues.reduce((sum, value) => sum + value, 0) / baselineValues.length
        : mean;

    return {
        mean,
        validCount: samples.length,
        total: students.length,
        samples,
        distribution,
        baselineMean,
        baselineCount: baselineValues.length,
        baselineMin: baselineValues.length ? Math.min(...baselineValues) : min,
        baselineMax: baselineValues.length ? Math.max(...baselineValues) : max
    };
}

function shapeProfile(
    students: DedupedStudent[],
    roster: BaItem[],
    config: PreferenceStatsConfig
): ShapeProfile | null {
    const picks: string[] = [];
    for (const student of students) {
        const shape = pickShape(student, config.bodyShapes);
        if (shape) picks.push(shape);
    }
    if (picks.length < config.minValidSamples) return null;

    const count = (values: string[]): Record<string, number> => {
        const result: Record<string, number> = {};
        for (const shape of config.bodyShapes) result[shape] = 0;
        for (const value of values) result[value] = (result[value] ?? 0) + 1;
        return result;
    };

    const mine = count(picks);
    const baselineValues = roster
        .map(item => item.bodyShape)
        .filter((value): value is string => typeof value === 'string' && config.bodyShapes.includes(value));
    const baseline = count(baselineValues);

    const shares: Record<string, number> = {};
    const baselineShares: Record<string, number> = {};
    let mostCommon = config.bodyShapes[0];
    let mostBiased: string | null = null;
    let bestBias = 0;

    for (const shape of config.bodyShapes) {
        shares[shape] = picks.length ? mine[shape] / picks.length : 0;
        baselineShares[shape] = baselineValues.length ? baseline[shape] / baselineValues.length : 0;
        if (mine[shape] > mine[mostCommon]) mostCommon = shape;
        // 只标记正偏离，且取偏离最大的一类
        const bias = shares[shape] - baselineShares[shape];
        if (bias > bestBias) {
            bestBias = bias;
            mostBiased = shape;
        }
    }

    return {
        validCount: picks.length,
        total: students.length,
        shares,
        baselineShares,
        baselineValidCount: baselineValues.length,
        mostCommon,
        mostBiased
    };
}

/**
 * 计算结果页的「喜好速写」。
 * favorites 需按名次顺序传入；roster 为与本次选择同源的全体候选。
 */
export function computePreferenceProfile(
    favorites: BaItem[],
    roster: BaItem[],
    config: PreferenceStatsConfig
): PreferenceProfile {
    const students = dedupeByStudent(favorites);
    return {
        total: students.length,
        formCount: favorites.length,
        age: numericProfile(students, roster, 'age', config.ageRange, config),
        height: numericProfile(students, roster, 'height', config.heightRange, config),
        bodyShape: shapeProfile(students, roster, config)
    };
}
