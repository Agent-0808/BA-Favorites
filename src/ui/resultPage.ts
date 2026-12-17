import { CONFIG } from '../config';
import type { BaItem } from '../core/types';
import { applyDisplayName } from '../data/ba';
import { computePreferenceProfile, type NumericProfile, type ShapeProfile } from '../data/stats';
import { fitSingleLineText } from '../utils/fitText';
import { createDialog } from './dialog';
import { getUiSettings, UI_SETTINGS_CHANGED_EVENT } from './uiSettings';

export interface ResultPageElements {
    screen: HTMLElement;
    pickerScreen: HTMLElement;
    grid: HTMLElement;
    count: HTMLElement;
    /** 标题与提示条，供分享页改写文案。 */
    title: HTMLElement;
    notice: HTMLElement;
    shareBtn: HTMLButtonElement;
    backBtn: HTMLButtonElement;
    /** 「喜好速写」统计区块容器。 */
    profile: HTMLElement;
}

export interface ResultPageOptions {
    /** 生成分享链接；不传时隐藏分享按钮。 */
    onShare?: (items: BaItem[]) => { url: string; omitted: number };
    /** 分享按钮文案，默认“分享”。 */
    shareLabel?: string;
}

/** 瓦片的宽高比，与 CSS 的 aspect-ratio 保持一致。 */
const TILE_ASPECT = 456 / 404;

const SVG_NS = 'http://www.w3.org/2000/svg';

/** 创建带类名的元素，减少统计区块里的重复代码。 */
function element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

/**
 * “结果”页：只读展示已排好的最爱，返回后继续原来的排序进度。
 * 目前只有方格布局，之后会在这里增加金字塔和分享链接。
 */
export class ResultPage {
    private items: BaItem[] = [];
    /** 与本次选择同源的全体候选，作为统计基准。 */
    private roster: BaItem[] = [];
    /** 身高图的显示模式；null 表示按样本量自动选择。 */
    private heightMode: 'dots' | 'curve' | null = null;
    private isOpen = false;
    private readonly onShare?: (items: BaItem[]) => { url: string; omitted: number };
    private readonly shareBaseLabel: string;
    private shareFeedbackTimer: number | undefined;

    constructor(
        private readonly elements: ResultPageElements,
        private readonly onBack: () => void,
        backLabel = '返回排序',
        options: ResultPageOptions = {}
    ) {
        this.onShare = options.onShare;
        this.shareBaseLabel = options.shareLabel ?? '分享';
        elements.backBtn.textContent = backLabel;
        // 页面切换与历史记录由路由层负责，这里只通知调用方
        elements.backBtn.addEventListener('click', () => {
            if (this.isOpen) this.onBack();
        });
        if (this.onShare) {
            elements.shareBtn.hidden = false;
            elements.shareBtn.textContent = this.shareBaseLabel;
            elements.shareBtn.addEventListener('click', () => {
                if (!this.isOpen || !this.onShare) return;
                const { url, omitted } = this.onShare(this.items);
                void this.copyShareLink(url, omitted);
            });
        } else {
            elements.shareBtn.hidden = true;
        }
        window.addEventListener('resize', () => {
            if (this.isOpen) this.layout();
        });
        // 结果页也提供显示设置入口，切换语言后需要自行重绘
        window.addEventListener(UI_SETTINGS_CHANGED_EVENT, () => {
            if (!this.isOpen) return;
            const settings = getUiSettings();
            for (const item of this.items) applyDisplayName(item, settings);
            this.render();
            this.layout();
        });
    }

    open(
        items: BaItem[],
        roster: BaItem[] = [],
        options: { title?: string; notice?: string } = {}
    ): void {
        if (items.length === 0) return;
        this.items = items;
        this.roster = roster;
        this.heightMode = null;
        this.isOpen = true;
        this.elements.title.textContent = options.title ?? '我的最爱';
        window.clearTimeout(this.shareFeedbackTimer);
        this.elements.shareBtn.textContent = this.shareBaseLabel;
        const notice = options.notice ?? '';
        this.elements.notice.textContent = notice;
        this.elements.notice.hidden = !notice;
        this.elements.pickerScreen.hidden = true;
        this.elements.screen.hidden = false;
        this.render();
        this.layout();
        window.scrollTo({ top: 0 });
    }

    /** 隐藏结果页；页面显示权由路由层控制，不在这里切换 pickerScreen。 */
    hide(): void {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.elements.screen.hidden = true;
    }

    /** 复制分享链接；剪贴板不可用时弹出弹窗让用户手动复制。 */
    private async copyShareLink(url: string, omitted: number): Promise<void> {
        const button = this.elements.shareBtn;
        try {
            if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
            await navigator.clipboard.writeText(url);
        } catch {
            this.showShareDialog(url);
            return;
        }
        button.textContent = omitted > 0 ? `已复制（仅前 ${CONFIG.share.maxItems} 名）` : '已复制';
        window.clearTimeout(this.shareFeedbackTimer);
        this.shareFeedbackTimer = window.setTimeout(() => {
            button.textContent = this.shareBaseLabel;
        }, 2000);
    }

    private showShareDialog(url: string): void {
        const textarea = document.createElement('textarea');
        textarea.className = 'share-link-textarea';
        textarea.readOnly = true;
        textarea.value = url;
        const content = document.createElement('div');
        content.append(textarea);
        const dialog = createDialog({
            title: '复制分享链接',
            content,
            actions: [
                {
                    label: '复制',
                    close: false,
                    onClick: () => {
                        textarea.select();
                        void navigator.clipboard?.writeText(textarea.value);
                    }
                },
                { label: '关闭', variant: 'ghost' }
            ]
        });
        dialog.open();
        textarea.focus();
        textarea.select();
    }

    private render(): void {
        const { grid, count } = this.elements;
        grid.innerHTML = '';
        count.textContent = String(this.items.length);

        this.items.forEach((item, index) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'fav-item';

            const tile = document.createElement('div');
            tile.className = 'tile';
            tile.dataset.id = item.id;
            tile.title = item.name;

            const image = document.createElement('img');
            image.src = item.image;
            image.alt = item.name;
            image.draggable = false;
            tile.append(image);

            const love = document.createElement('span');
            love.className = 'tile-love';
            const heart = document.createElement('span');
            heart.className = 'heart';
            heart.textContent = '♥';
            heart.setAttribute('aria-hidden', 'true');
            const rank = document.createElement('span');
            rank.textContent = String(index + 1);
            love.append(heart, rank);
            tile.append(love);

            const name = document.createElement('span');
            name.className = 'fav-name';
            name.textContent = item.name;
            name.title = item.name;

            wrapper.append(tile, name);
            grid.append(wrapper);
        });

        this.renderStats();
    }

    /** 渲染网格下方的「我的偏好」；三个维度都不可用时整块隐藏。 */
    private renderStats(): void {
        const root = this.elements.profile;
        root.innerHTML = '';

        const profile = computePreferenceProfile(this.items, this.roster, CONFIG.preferenceStats);
        const hasAny = Boolean(profile.age || profile.height || profile.bodyShape);
        root.hidden = !hasAny;
        if (!hasAny) return;

        const head = element('div', 'preference-head');
        head.dataset.tip = '按名次加权，无档案的角色不计入';
        const title = element('h2', 'section-title', '我的偏好');
        title.append(this.createPreferenceTip());
        head.append(title);
        root.append(head);

        const cards = element('div', 'stats preference-stats');
        if (profile.age) cards.append(this.createStatCard('平均年龄', `${profile.age.mean.toFixed(1)} 岁`));
        if (profile.height) cards.append(this.createStatCard('平均身高', `${Math.round(profile.height.mean)} cm`));
        if (profile.bodyShape) cards.append(this.createStatCard('偏爱体型', profile.bodyShape.mostCommon));
        root.append(cards);

        const charts = element('div', 'preference-charts');
        if (profile.age) charts.append(this.renderAge(profile.age));
        if (profile.height) charts.append(this.renderHeight(profile.height));
        if (profile.bodyShape) charts.append(this.renderShape(profile.bodyShape));
        root.append(charts);
    }

    /** 「我的偏好」标题旁的圆圈问号图标，悬停/聚焦时在标题上方显示统计口径。 */
    private createPreferenceTip(): HTMLElement {
        const tip = element('span', 'pref-tip');
        tip.tabIndex = 0;
        return tip;
    }

    private createStatCard(label: string, value: string): HTMLElement {
        const card = element('div', 'stat');
        card.append(element('span', 'stat-label', label), element('span', 'stat-value', value));
        return card;
    }

    private createChartHead(title: string, cover: string): HTMLElement {
        const head = element('div', 'pref-chart-head');
        head.append(element('span', 'pref-chart-title', title), element('span', 'pref-chart-cover', cover));
        return head;
    }

    /** 通用图例项：色标 + 文字。 */
    private createLegendItem(variant: 'mine' | 'all', text: string): HTMLElement {
        const node = element('span', `pref-legend-item${variant === 'all' ? ' is-all' : ''}`);
        node.append(element('i', 'pref-legend-swatch'), element('span', '', text));
        return node;
    }

    /** 身高均值图例：数值放在标题行，避免胶囊遮挡图形。 */
    private createHeightLegend(profile: NumericProfile): HTMLElement {
        const legend = element('div', 'pref-legend');
        legend.append(this.createLegendItem('mine', `我的 ${Math.round(profile.mean)} cm`));
        if (profile.baselineCount > 0) legend.append(this.createLegendItem('all', `全体 ${Math.round(profile.baselineMean)} cm`));
        return legend;
    }

    /** 体型图例：实色块对应柱子填充。 */
    private createShapeLegend(): HTMLElement {
        const legend = element('div', 'pref-legend');
        legend.append(this.createLegendItem('mine', '我的'), this.createLegendItem('all', '全体'));
        return legend;
    }

    /** 身高图的手动模式切换，位于图例下方靠左。 */
    private createHeightModeToggle(useCurve: boolean): HTMLElement {
        const group = element('div', 'pref-mode-toggle');
        const button = (mode: 'dots' | 'curve', label: string): HTMLElement => {
            const active = useCurve === (mode === 'curve');
            const node = element('button', `pref-mode-btn${active ? ' is-active' : ''}`, label);
            node.type = 'button';
            node.addEventListener('click', () => {
                if (this.heightMode === mode) return;
                this.heightMode = mode;
                this.renderStats();
            });
            return node;
        };
        group.append(button('dots', '点阵'), button('curve', '曲线'));
        return group;
    }

    /** 年龄竖柱：无坐标轴，柱顶数值胶囊，柱下岁数。 */
    private renderAge(profile: NumericProfile): HTMLElement {
        const figure = element('figure', 'pref-chart pref-chart--age');
        figure.append(this.createChartHead('年龄分布', `有档案 ${profile.validCount} / ${profile.total} 位`));

        // 跨度过大时只保留出现过的年龄，避免柱子过密
        const points = profile.distribution.length <= 7
            ? profile.distribution
            : profile.distribution.filter(point => point.count > 0);
        const maxCount = Math.max(1, ...points.map(point => point.count));

        const bars = element('div', 'pref-bars');
        for (const point of points) {
            const column = element('div', 'pref-bar-col');
            const track = element('div', 'pref-bar-track');
            const bar = element('div', `pref-bar${point.count === maxCount ? ' is-top' : ''}`);
            bar.style.height = `${Math.max(3, (point.count / maxCount) * 100)}%`;
            bar.append(element('span', 'pref-bar-value', String(point.count)));
            track.append(bar);
            column.append(track, element('span', 'pref-bar-label', String(point.value)));
            bars.append(column);
        }
        figure.append(bars);
        return figure;
    }

    /** 身高尺：点带图，圆点大小对应名次，虚线标出你与全体的均值。 */
    private renderHeight(profile: NumericProfile): HTMLElement {
        const figure = element('figure', 'pref-chart pref-chart--height');

        // 范围取当前样本与全体均值的最小/最大值，向外取整到 5cm
        const values = profile.samples.map(sample => sample.value);
        const lo = Math.floor(Math.min(...values, profile.baselineMean) / 5) * 5;
        const hi = Math.ceil(Math.max(...values, profile.baselineMean) / 5) * 5;
        const span = Math.max(1, hi - lo);
        const ratio = (value: number): number => Math.min(1, Math.max(0, (value - lo) / span));

        const useCurve = this.heightMode === null
            ? profile.samples.length >= CONFIG.preferenceStats.heightCurveMinSamples
            : this.heightMode === 'curve';

        const head = this.createChartHead('身高分布', `有档案 ${profile.validCount} / ${profile.total} 位`);
        head.append(this.createHeightLegend(profile), this.createHeightModeToggle(useCurve));
        figure.append(head);

        const ruler = element('div', 'pref-ruler');
        const track = element('div', 'pref-ruler-track');

        // 两侧留 2% 内边距，避免端点被裁切
        const position = (value: number): number => 2 + ratio(value) * 96;

        // 大样本用密度曲线，小样本用点阵
        const density = useCurve ? this.createHeightDensity(profile.samples, lo, span, position) : null;
        if (density) {
            track.append(density);
        } else {
            // 同身高的点上下堆叠成点柱，避免互相覆盖；点越大仍代表名次越靠前
            const groupsByHeight = new Map<number, NumericProfile['samples']>();
            for (const sample of profile.samples) {
                const list = groupsByHeight.get(sample.value) ?? [];
                list.push(sample);
                groupsByHeight.set(sample.value, list);
            }
            const TRACK_HEIGHT = 64; // 与 .pref-ruler-track 的高度保持一致
            const PAD = 3;
            const GAP = 1;
            for (const [value, group] of groupsByHeight) {
                const ordered = [...group].sort((a, b) => a.rank - b.rank);
                const sizes = ordered.map(sample => Math.max(9, 16 - (sample.rank - 1) * 0.8));
                const natural = sizes.reduce((sum, size) => sum + size, 0) + GAP * (sizes.length - 1);
                const scale = natural > TRACK_HEIGHT - PAD * 2 ? (TRACK_HEIGHT - PAD * 2) / natural : 1;
                let bottom = TRACK_HEIGHT - PAD;

                ordered.forEach((sample, index) => {
                    const size = sizes[index] * scale;
                    const dot = element('span', 'pref-dot');
                    dot.style.left = `${position(value)}%`;
                    dot.style.top = `${bottom - size / 2}px`;
                    dot.style.setProperty('--dot-size', `${size.toFixed(1)}px`);
                    dot.title = `${sample.value} cm`;
                    track.append(dot);
                    bottom -= size + GAP * scale;
                });
            }
        }

        // 均值虚线放在数据层之上，数值在标题行的图例里展示
        const addMean = (value: number, variant: 'mine' | 'all'): void => {
            const marker = element('span', `pref-ruler-mean${variant === 'all' ? ' is-all' : ''}`);
            marker.style.left = `${position(value)}%`;
            track.append(marker);
        };
        if (profile.baselineCount > 0) addMean(profile.baselineMean, 'all');
        addMean(profile.mean, 'mine');
        ruler.append(track);

        // 刻度按区间自动取 5cm 或 10cm 一档，并保证两端都有标签
        const step = span <= 50 ? 5 : 10;
        const tickValues: number[] = [];
        for (let value = lo; value <= hi; value += step) tickValues.push(value);
        if (tickValues[tickValues.length - 1] !== hi) tickValues.push(hi);

        const ticks = element('div', 'pref-ruler-ticks');
        for (const value of tickValues) {
            const tick = element('span', 'pref-ruler-tick', String(value));
            tick.style.left = `${position(value)}%`;
            ticks.append(tick);
        }
        ruler.append(ticks);
        figure.append(ruler);
        return figure;
    }

    /** 大样本身高分布：基于 5cm 分箱计数的平滑曲线 + 柱状图。 */
    private createHeightDensity(
        samples: NumericProfile['samples'],
        lo: number,
        span: number,
        position: (value: number) => number
    ): SVGSVGElement {
        const values = samples.map(sample => sample.value);

        // 5cm 分箱：柱高表示人数，也是曲线的数据来源
        const BIN = 5;
        const binCount = Math.max(1, Math.round(span / BIN));
        const counts = new Array<number>(binCount).fill(0);
        for (const value of values) {
            counts[Math.min(binCount - 1, Math.floor((value - lo) / BIN))]++;
        }
        const maxCount = Math.max(1, ...counts);

        // 对分箱计数做高斯平滑：峰位跟随最高柱，带宽越小越贴合柱子的台阶
        const bandwidth = Math.max(1, CONFIG.preferenceStats.heightCurveBandwidth);
        const centers = counts.map((_, index) => lo + (index + 0.5) * BIN);
        const densityAt = (value: number): number => {
            let sum = 0;
            for (let index = 0; index < counts.length; index++) {
                if (!counts[index]) continue;
                sum += counts[index] * Math.exp(-0.5 * ((value - centers[index]) / bandwidth) ** 2);
            }
            return sum;
        };

        const STEPS = 160;
        const points = Array.from({ length: STEPS + 1 }, (_, index) => {
            const value = lo + (span * index) / STEPS;
            return { x: position(value) * 10, density: densityAt(value) };
        });
        const peak = Math.max(...points.map(point => point.density)) || 1;
        // 峰值贴合画布顶部，与最高柱同高
        const yOf = (density: number): number => 98 - (density / peak) * 92;
        const line = points
            .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${yOf(point.density).toFixed(1)}`)
            .join(' ');

        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', 'pref-density');
        svg.setAttribute('viewBox', '0 0 1000 100');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.setAttribute('aria-hidden', 'true');

        for (const [index, count] of counts.entries()) {
            const start = lo + index * BIN;
            const x0 = position(start) * 10;
            const x1 = position(Math.min(lo + span, start + BIN)) * 10;
            const height = (count / maxCount) * 92;
            const rect = document.createElementNS(SVG_NS, 'rect');
            rect.setAttribute('class', 'pref-density-bars');
            rect.setAttribute('x', (x0 + 0.6).toFixed(1));
            rect.setAttribute('y', (98 - height).toFixed(1));
            rect.setAttribute('width', Math.max(0.5, x1 - x0 - 1.2).toFixed(1));
            rect.setAttribute('height', height.toFixed(1));
            svg.append(rect);
        }

        const area = document.createElementNS(SVG_NS, 'path');
        area.setAttribute('class', 'pref-density-area');
        area.setAttribute('d', `${line} L${points[points.length - 1].x.toFixed(1)} 98 L${points[0].x.toFixed(1)} 98 Z`);
        svg.append(area);

        const curve = document.createElementNS(SVG_NS, 'path');
        curve.setAttribute('class', 'pref-density-line');
        curve.setAttribute('d', line);
        svg.append(curve);

        return svg;
    }

    /** 体型并排柱：实色为你的榜单，半透明为全体，正偏离最大的一类挂角标。 */
    private renderShape(profile: ShapeProfile): HTMLElement {
        const figure = element('figure', 'pref-chart pref-chart--shape');
        const head = this.createChartHead('体型偏好', `有档案 ${profile.validCount} / ${profile.total} 位`);
        head.append(this.createShapeLegend());
        figure.append(head);

        const shapes = CONFIG.preferenceStats.bodyShapes;
        const maxShare = Math.max(
            0.01,
            ...shapes.map(shape => Math.max(profile.shares[shape] ?? 0, profile.baselineShares[shape] ?? 0))
        );

        const groups = element('div', 'pref-shape-groups');
        for (const shape of shapes) {
            const group = element('div', 'pref-shape-group');
            const bars = element('div', 'pref-shape-bars');
            bars.append(
                this.createShapeBar(profile.shares[shape] ?? 0, maxShare, 'is-mine'),
                this.createShapeBar(profile.baselineShares[shape] ?? 0, maxShare, 'is-all')
            );
            // 「最偏」放在对应柱子的正上方；仅该类多出一行，底部对齐不受影响
            if (profile.mostBiased === shape) group.append(element('span', 'pref-shape-badge', '最偏'));
            group.append(bars);

            const labelRow = element('div', 'pref-shape-label');
            labelRow.append(element('span', 'pref-bar-label', shape));
            group.append(labelRow);
            groups.append(group);
        }
        figure.append(groups);
        return figure;
    }

    private createShapeBar(share: number, maxShare: number, variant: 'is-mine' | 'is-all'): HTMLElement {
        const bar = element('div', `pref-shape-bar ${variant}`);
        bar.style.height = `${Math.max(3, (share / maxShare) * 100)}%`;
        bar.append(element('span', 'pref-bar-value', `${Math.round(share * 100)}%`));
        return bar;
    }

    /** 枚举可行列数，按宽高比、空位和是否超出首屏评分，取最优。 */
    private layout(): void {
        const { grid } = this.elements;
        const count = this.items.length;
        if (count === 0) return;

        const body = grid.parentElement;
        const header = this.elements.screen.querySelector<HTMLElement>('.app-header');
        if (!body) return;

        // 手机竖屏用更小的间距和下限，避免只能排两列
        const compact = window.matchMedia('(max-width: 600px)').matches;
        const gap = compact ? CONFIG.result.compactGap : CONFIG.result.gap;
        const minTile = compact ? CONFIG.result.compactMinTile : CONFIG.result.minTile;
        const { maxTile, targetRatio, emptyWeight, overflowWeight } = CONFIG.result;
        const bodyStyle = getComputedStyle(body);
        const paddingX = parseFloat(bodyStyle.paddingLeft) + parseFloat(bodyStyle.paddingRight);
        const paddingY = parseFloat(bodyStyle.paddingTop) + parseFloat(bodyStyle.paddingBottom);
        // 用容器的宽度而不是网格自身，避免上一次设置的固定宽度影响下一次排版
        const availableWidth = body.clientWidth - paddingX;
        const availableHeight = window.innerHeight - (header?.offsetHeight ?? 0) - paddingY - 16;

        // 名称行高度和间距从实际卡片读取，避免写死字号
        const firstItem = grid.querySelector<HTMLElement>('.fav-item');
        const name = firstItem?.querySelector<HTMLElement>('.fav-name');
        const firstTile = firstItem?.querySelector<HTMLElement>('.tile');
        const nameHeight = name?.offsetHeight ?? 17;
        const nameGap = name && firstTile ? name.offsetTop - firstTile.offsetTop - firstTile.offsetHeight : 5;
        const nameRowHeight = nameHeight + nameGap;

        const maxCols = Math.max(1, Math.floor((availableWidth + gap) / (minTile + gap)));
        const limit = Math.min(count, maxCols);
        // 宽屏下只要排得下，就不选“竖长条”（例如 3 个排成 1×3）
        const preferLandscape = maxCols * maxCols >= count;
        let best: { cols: number; tile: number; empty: number; score: number } | null = null;

        for (let cols = 1; cols <= limit; cols++) {
            const rows = Math.ceil(count / cols);
            const tileByWidth = (availableWidth - gap * (cols - 1)) / cols;
            const tileByHeight = (availableHeight - gap * (rows - 1) - rows * nameRowHeight)
                / (rows * TILE_ASPECT);
            const tile = Math.max(minTile, Math.min(maxTile, tileByWidth, tileByHeight));

            const blockWidth = cols * tile + gap * (cols - 1);
            const blockHeight = rows * (tile * TILE_ASPECT + nameRowHeight) + gap * (rows - 1);
            const empty = cols * rows - count;
            const overflow = Math.max(0, blockHeight - availableHeight) / availableHeight;
            const score = Math.abs(blockWidth / blockHeight - targetRatio)
                + emptyWeight * (empty / count)
                + overflowWeight * overflow
                + (preferLandscape && cols < rows ? 10 : 0);

            const better = !best
                || score < best.score - 1e-9
                || (Math.abs(score - best.score) < 1e-9
                    && (empty < best.empty || (empty === best.empty && tile > best.tile)));
            if (better) best = { cols, tile, empty, score };
        }

        if (!best) return;

        const tileWidth = Math.floor(best.tile);
        const blockWidth = Math.floor(best.cols * tileWidth + gap * (best.cols - 1));
        // 间距与宽度共用同一来源，确保列数不会被 CSS 的 gap 挤成别的数目
        grid.style.setProperty('--result-gap', `${gap}px`);
        grid.style.setProperty('--tile-width', `${tileWidth}px`);
        grid.style.width = `${blockWidth}px`;

        // 卡片宽度确定后再按实际可用宽度收缩名称字号
        fitSingleLineText(grid.querySelectorAll<HTMLElement>('.fav-name'));
    }
}
