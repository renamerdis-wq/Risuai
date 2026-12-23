/** 아주 작은 DOM 도우미. 원문과 AI 출력은 항상 textContent 로만 넣는다. */

export type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown>;

export function h(spec: string, props?: Props | Child, ...children: Child[]): HTMLElement {
  const [tagAndId, ...classes] = spec.split('.');
  const [tag, id] = tagAndId.split('#');
  const el = document.createElement(tag || 'div');
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  let kids = children;
  if (props !== undefined && props !== null && typeof props === 'object' && !(props instanceof Node) && !Array.isArray(props)) {
    for (const [k, v] of Object.entries(props as Props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      else if (k === 'class') el.className += (el.className ? ' ' : '') + String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k === 'html') el.innerHTML = String(v); // 내장 아이콘 전용. 외부 문자열에는 쓰지 않는다.
      else if (k in el && k !== 'list') (el as any)[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  } else {
    kids = [props as Child, ...children];
  }
  append(el, kids);
  // 접힌 내용을 펼치면 아래 고정 버튼에 가리지 않게 위로 끌어올린다.
  if (el.tagName === 'DETAILS') el.addEventListener('toggle', () => (el as HTMLDetailsElement).open && !el.hasAttribute('data-noscroll') && el.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  return el;
}

function append(el: Node, kids: Child[]): void {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

const svg = (d: string, extra = '') =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

export const ICON = {
  today: svg('<path d="M12 3l8.5 15.5H3.5z"/>'),
  library: svg('<path d="M5 4h4v16H5zM11 4h4v16h-4z"/><path d="M17 6l3 .8-3 13-3-.8"/>'),
  vocab: svg('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 00-.1-1.3l2-1.5-2-3.4-2.3.9a7 7 0 00-2.2-1.3L14 3h-4l-.4 2.4a7 7 0 00-2.2 1.3l-2.3-.9-2 3.4 2 1.5A7 7 0 005 12c0 .4 0 .9.1 1.3l-2 1.5 2 3.4 2.3-.9a7 7 0 002.2 1.3L10 21h4l.4-2.4a7 7 0 002.2-1.3l2.3.9 2-3.4-2-1.5c.1-.4.1-.9.1-1.3z"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  chat: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  spark: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
  edit: svg('<path d="M4 20l1-4L16.5 4.5l3 3L8 19z"/>'),
  more: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'),
};

/** 삼각형 심볼 */
export const LOGO = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3.2c.8 0 1.5.4 1.9 1.1l7.2 12.6c.8 1.4-.2 3.1-1.9 3.1H4.8c-1.7 0-2.7-1.7-1.9-3.1L10.1 4.3c.4-.7 1.1-1.1 1.9-1.1z" fill="currentColor"/></svg>`;

export function icon(name: keyof typeof ICON): HTMLElement {
  return h('span.ico', { html: ICON[name] });
}

export function btn(label: Child, onclick: (e: Event) => void, cls = '', props: Props = {}): HTMLButtonElement {
  return h('button.btn' + (cls ? '.' + cls.split(' ').join('.') : ''), { type: 'button', onclick, ...props }, label) as HTMLButtonElement;
}

export function chip(label: string, cls = ''): HTMLElement {
  return h('span.chip' + (cls ? '.' + cls : ''), label);
}
