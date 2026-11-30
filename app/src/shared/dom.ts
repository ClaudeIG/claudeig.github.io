// Small DOM helpers any app can use.

type Child = Node | string | null | false | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (name === 'class') el.className = String(value);
    else if (name.startsWith('on') && typeof value === 'function') {
      el.addEventListener(name.slice(2), value as EventListener);
    } else if (name in el && !name.startsWith('aria')) {
      (el as unknown as Record<string, unknown>)[name] = value;
    } else el.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of children) {
    if (child) el.append(child);
  }
  return el;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or no clipboard permission: fall back to a hidden field.
    try {
      const field = h('textarea', { value: text, readOnly: true, class: 'sr-only' });
      document.body.append(field);
      field.select();
      const ok = document.execCommand('copy');
      field.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** A short confirmation at the bottom of the screen, announced to screen readers. */
export function toast(text: string): void {
  let region = document.getElementById('toast');
  if (!region) {
    region = h('div', {
      id: 'toast',
      role: 'status',
      'aria-live': 'polite',
      class: 'toast toast-center toast-bottom no-print z-50 w-max max-w-[92vw] whitespace-normal',
    });
    document.body.append(region);
  }
  region.replaceChildren(
    h('div', { class: 'alert border-0 bg-neutral px-5 py-3 font-medium text-neutral-content shadow-xl' }, text),
  );
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => region?.replaceChildren(), 4000);
}
