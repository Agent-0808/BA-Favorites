import { createDialog } from './dialog';

/** 弹窗正文中的一条链接。 */
interface AboutLink {
    label: string;
    href: string;
    /** 可选图标，目前仅 GitHub 链接使用。 */
    icon?: 'github';
}

/** 段落内的一段文字或链接。 */
type AboutInline = string | AboutLink;

/** 区块：普通段落，或独立成行的链接。 */
type AboutBlock = { kind: 'text'; parts: AboutInline[] } | { kind: 'link'; link: AboutLink };

/** 弹窗正文的一个分区。 */
interface AboutSection {
    title: string;
    blocks: AboutBlock[];
}

const ABOUT_SECTIONS: AboutSection[] = [
    {
        title: '项目说明',
        blocks: [
            {
                kind: 'text',
                parts: [
                    '基于 ',
                    { label: 'Favorite Picker', href: 'https://github.com/antialiasis/favorite-picker' },
                    ' 改造的《蔚蓝档案》角色喜好排序工具：通过反复从一批角色中选出更喜欢的角色，逐轮淘汰，最终得到完整的喜好排名。'
                ]
            }
        ]
    },
    {
        title: '数据来源',
        blocks: [
            {
                kind: 'text',
                parts: [
                    '角色数据来自 ',
                    { label: 'BA-characters-internal-id', href: 'https://github.com/Agent-0808/BA-characters-internal-id' }
                ]
            },
            {
                kind: 'text',
                parts: [
                    '上游数据源及角色图片来自 ',
                    { label: '基沃托斯古书馆', href: 'https://kivo.wiki' }
                ]
            }
        ]
    },
    {
        title: '使用的包',
        blocks: [
            { kind: 'link', link: { label: 'ba-click-fx', href: 'https://github.com/CialloKing/ba-click-fx' } },
            { kind: 'link', link: { label: 'SortableJS', href: 'https://github.com/SortableJS/Sortable' } }
        ]
    },
    {
        title: '开源协议',
        blocks: [
            {
                kind: 'text',
                parts: [
                    '本项目代码以 ',
                    { label: 'MIT', href: 'https://opensource.org/license/mit' },
                    ' 协议开源；角色数据以 ',
                    { label: 'CC BY-SA 4.0', href: 'https://creativecommons.org/licenses/by-sa/4.0/' },
                    ' 协议提供，与 ',
                    { label: 'BA-characters-internal-id', href: 'https://github.com/Agent-0808/BA-characters-internal-id' },
                    ' 项目保持一致。'
                ]
            }
        ]
    },
    {
        title: '相关链接',
        blocks: [
            { kind: 'link', link: { label: 'GitHub 仓库', href: 'https://github.com/Agent-0808/BA-Favorites', icon: 'github' } },
            { kind: 'link', link: { label: '上游项目 Favorite Picker', href: 'https://github.com/antialiasis/favorite-picker' } }
        ]
    }
];

/** GitHub 图标，与页面 header 中原本的按钮保持一致。 */
function createGitHubIcon(): SVGSVGElement {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z');
    svg.append(path);
    return svg;
}

function createAboutLink(link: AboutLink, className?: string): HTMLAnchorElement {
    const anchor = document.createElement('a');
    if (className) anchor.className = className;
    anchor.href = link.href;
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    if (link.icon === 'github') anchor.append(createGitHubIcon());
    anchor.append(link.label);
    return anchor;
}

function renderInline(parent: HTMLElement, parts: AboutInline[]): void {
    for (const part of parts) {
        parent.append(typeof part === 'string' ? part : createAboutLink(part));
    }
}

/** 「关于」弹窗正文：按数据描述渲染分区。 */
function buildAboutContent(): DocumentFragment {
    const fragment = document.createDocumentFragment();
    for (const section of ABOUT_SECTIONS) {
        const element = document.createElement('section');
        element.className = 'ba-dialog-section';

        const title = document.createElement('h3');
        title.className = 'ba-dialog-section-title';
        title.textContent = section.title;
        element.append(title);

        for (const block of section.blocks) {
            if (block.kind === 'text') {
                const paragraph = document.createElement('p');
                renderInline(paragraph, block.parts);
                element.append(paragraph);
            } else {
                const anchor = createAboutLink(block.link, 'ba-link-row');
                const arrow = document.createElement('span');
                arrow.className = 'ba-link-arrow';
                arrow.setAttribute('aria-hidden', 'true');
                arrow.textContent = '↗';
                anchor.append(arrow);
                element.append(anchor);
            }
        }

        fragment.append(element);
    }
    return fragment;
}

/** 「关于」弹窗：开始页与选择页共用。 */
export function setupAboutDialog(): void {
    const dialog = createDialog({ title: '关于', content: buildAboutContent() });
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-open-about]')) {
        btn.addEventListener('click', () => dialog.open());
    }
}
