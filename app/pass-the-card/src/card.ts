import './styles.css';
import './fonts.css';
import {
  COLORS,
  FONTS,
  LIMITS,
  countChars,
  errorText,
  formatDate,
  known,
  manageUrl,
  occasionOf,
  openUrl,
  parseHash,
  signUrl,
  signedCount,
  COVERS,
} from './lib';
import { ApiError, BASE, api, copyText, coreAction, h, store, toast, track } from './shared';

interface Card {
  id: string;
  occasion: string;
  cover: string;
  title: string;
  note: string;
  locked: boolean;
  createdAt: number;
  expiresAt: number;
}

interface Message {
  id: string;
  body: string;
  font: string;
  color: string;
  createdAt: number;
}

interface State {
  card: Card;
  messages: Message[];
  canManage: boolean;
  manageKey: string | null;
  view: 'sign' | 'open';
  opened: boolean;
  justCreated: boolean;
  signed: boolean;
  writing: boolean;
  editing: string | null;
  draft: { body: string; font: string; color: string };
  busy: boolean;
  formError: string;
}

const root = document.getElementById('app') as HTMLElement;
let state: State | null = null;

const code = (e: unknown): string => (e instanceof ApiError ? e.code : 'unavailable');

function showMessage(title: string, text: string, retry?: () => void): void {
  root.replaceChildren(
    h(
      'section',
      { class: 'panel center' },
      h('h1', {}, title),
      h('p', {}, text),
      retry ? h('p', {}, h('button', { class: 'btn primary', type: 'button', onclick: retry }, 'Try again')) : null,
      h('p', {}, h('a', { class: 'btn', href: BASE }, 'Start a new card')),
    ),
  );
}

async function start(): Promise<void> {
  const route = parseHash(location.hash);
  if (!route) {
    showMessage('No card here', 'This link is missing its card code. Check that the whole link was copied.');
    return;
  }
  if (route.manageKey) {
    // Remember the organiser on this device, then show the safe link in the
    // address bar so the private one isn't passed around by accident.
    store.setManage(route.id, route.manageKey);
    history.replaceState(null, '', `#${route.id}`);
  }
  const manageKey = store.keys(route.id).manage ?? null;
  root.replaceChildren(h('p', { class: 'loading' }, 'Opening the card…'));
  try {
    const data = await api<{ card: Card; messages: Message[]; canManage: boolean }>('GET', `/cards/${route.id}`, {
      key: manageKey,
    });
    let justCreated = false;
    try {
      justCreated = sessionStorage.getItem('ptc.created') === route.id;
      if (justCreated) sessionStorage.removeItem('ptc.created');
    } catch {
      // Ignore.
    }
    state = {
      card: data.card,
      messages: data.messages,
      canManage: data.canManage,
      manageKey: data.canManage ? manageKey : null,
      view: route.view,
      opened: false,
      justCreated,
      signed: false,
      writing: true,
      editing: null,
      draft: { body: '', font: FONTS[0].id, color: COLORS[0].id },
      busy: false,
      formError: '',
    };
    document.title = `${data.card.title} · Pass the Card`;
    render();
  } catch (e) {
    if (code(e) === 'not_found') {
      store.forget(route.id);
      showMessage('This card is gone', errorText('not_found'));
    } else {
      showMessage("Can't open the card right now", errorText(code(e)), () => void start());
    }
  }
}

// ---- Actions ----

async function shareSignLink(native: boolean): Promise<void> {
  if (!state) return;
  const url = signUrl(location.origin, state.card.id);
  if (native) {
    try {
      await navigator.share({ title: state.card.title, text: `Sign the card: ${state.card.title}`, url });
    } catch {
      return; // Cancelled.
    }
  } else if (await copyText(url)) {
    toast('Link copied. Paste it in your group chat or email.');
  } else {
    toast('Copying failed. Select the link and copy it by hand.');
    return;
  }
  track('card-share');
  // For an organiser, the core action is making a card and passing its link on.
  if (state.canManage) coreAction();
}

async function copyRecipientLink(): Promise<void> {
  if (!state) return;
  if (await copyText(openUrl(location.origin, state.card.id))) {
    toast("Recipient's link copied. Send it to the person the card is for.");
    track('card-give');
  }
}

async function copyManageLink(): Promise<void> {
  if (!state?.manageKey) return;
  if (await copyText(manageUrl(location.origin, state.card.id, state.manageKey))) {
    toast('Private organiser link copied. Keep it to yourself.');
  }
}

async function toggleLock(): Promise<void> {
  if (!state?.manageKey) return;
  const locked = !state.card.locked;
  try {
    await api('PUT', `/cards/${state.card.id}`, { body: { locked }, key: state.manageKey });
    state.card.locked = locked;
    render();
    toast(locked ? 'Card closed: no new messages.' : 'Card open for signing again.');
  } catch (e) {
    toast(errorText(code(e)));
  }
}

async function deleteCard(): Promise<void> {
  if (!state?.manageKey) return;
  if (!confirm('Delete this card and all its messages for everyone? This cannot be undone.')) return;
  try {
    await api('DELETE', `/cards/${state.card.id}`, { key: state.manageKey });
    store.forget(state.card.id);
    state = null;
    showMessage('Card deleted', 'The card and all its messages have been deleted from the server.');
  } catch (e) {
    toast(errorText(code(e)));
  }
}

async function removeMessage(message: Message): Promise<void> {
  if (!state) return;
  const own = store.keys(state.card.id).edits[message.id];
  const key = own ?? state.manageKey;
  if (!key) return;
  if (!confirm(own ? 'Delete your message?' : 'Remove this message from the card?')) return;
  try {
    await api('DELETE', `/cards/${state.card.id}/messages/${message.id}`, { key });
    store.dropEdit(state.card.id, message.id);
    state.messages = state.messages.filter((m) => m.id !== message.id);
    if (state.editing === message.id) cancelEdit();
    render();
    toast('Message removed.');
  } catch (e) {
    toast(errorText(code(e)));
  }
}

function startEdit(message: Message): void {
  if (!state) return;
  state.editing = message.id;
  state.writing = true;
  state.formError = '';
  state.draft = {
    body: message.body,
    font: known(FONTS, message.font),
    color: known(COLORS, message.color),
  };
  render();
  const box = document.getElementById('body') as HTMLTextAreaElement | null;
  box?.focus();
  box?.scrollIntoView({ block: 'center' });
}

function cancelEdit(): void {
  if (!state) return;
  state.editing = null;
  state.formError = '';
  state.draft = { ...state.draft, body: '' };
  state.writing = !state.signed;
}

async function submitMessage(event: Event): Promise<void> {
  event.preventDefault();
  if (!state || state.busy) return;
  const body = state.draft.body.trim();
  if (!body) {
    state.formError = 'Write a few words first.';
    render();
    document.getElementById('body')?.focus();
    return;
  }
  if (countChars(body) > LIMITS.body) {
    state.formError = `Please keep it under ${LIMITS.body} characters.`;
    render();
    return;
  }
  state.busy = true;
  state.formError = '';
  render();
  const payload = { body, font: state.draft.font, color: state.draft.color };
  const cardId = state.card.id;
  try {
    if (state.editing) {
      const id = state.editing;
      const saved = await api<Message>('PUT', `/cards/${cardId}/messages/${id}`, {
        body: payload,
        key: store.keys(cardId).edits[id],
      });
      state.messages = state.messages.map((m) => (m.id === id ? { ...m, ...payload, body: saved.body ?? body } : m));
      state.editing = null;
      state.draft.body = '';
      state.writing = !state.signed;
      toast('Your message was updated.');
    } else {
      const saved = await api<Message & { editKey: string }>('POST', `/cards/${cardId}/messages`, { body: payload });
      store.setEdit(cardId, saved.id, saved.editKey);
      state.messages.push({ id: saved.id, body: saved.body, font: saved.font, color: saved.color, createdAt: saved.createdAt });
      state.draft.body = '';
      state.signed = true;
      state.writing = false;
      track('card-sign');
      coreAction();
    }
  } catch (e) {
    state.formError = errorText(code(e));
    if (code(e) === 'locked') state.card.locked = true;
  }
  state.busy = false;
  render();
  if (state.signed && !state.writing) document.getElementById('thanks')?.focus();
}

// ---- Rendering. User text only ever goes in as text, never as HTML. ----

function organiserPanel(s: State): HTMLElement {
  const url = signUrl(location.origin, s.card.id);
  const canShare = typeof navigator.share === 'function';
  return h(
    'section',
    { class: 'panel organiser no-print', 'aria-labelledby': 'org-title' },
    h('h2', { id: 'org-title' }, s.justCreated ? 'Your card is ready. Now pass it around!' : "You're the organiser of this card"),
    h('p', {}, 'Send this link to everyone who should sign. They need no account and no app.'),
    h(
      'div',
      { class: 'linkrow' },
      h('input', {
        class: 'linkbox',
        type: 'text',
        readOnly: true,
        value: url,
        'aria-label': 'Link for signing the card',
        onfocus: (e: Event) => (e.target as HTMLInputElement).select(),
      }),
      h('button', { class: 'btn primary', type: 'button', onclick: () => void shareSignLink(false) }, 'Copy link'),
      canShare ? h('button', { class: 'btn', type: 'button', onclick: () => void shareSignLink(true) }, 'Share…') : null,
    ),
    h('h3', {}, 'When everyone has signed'),
    h(
      'div',
      { class: 'tools' },
      h('button', { class: 'btn', type: 'button', onclick: () => void copyRecipientLink() }, "Copy the recipient's link"),
      h('button', { class: 'btn', type: 'button', onclick: () => window.print() }, 'Print'),
      h(
        'button',
        { class: 'btn', type: 'button', onclick: () => void toggleLock() },
        s.card.locked ? 'Reopen for signing' : 'Close for signing',
      ),
    ),
    h(
      'p',
      { class: 'small' },
      "The recipient's link opens like a card, without the signing box. This device remembers that you're the organiser. To manage the card from another device, ",
      h('button', { class: 'linklike', type: 'button', onclick: () => void copyManageLink() }, 'copy your private organiser link'),
      " and keep it to yourself. You can also ",
      h('button', { class: 'linklike danger', type: 'button', onclick: () => void deleteCard() }, 'delete the card'),
      '.',
    ),
  );
}

function cover(s: State): HTMLElement {
  const occasion = occasionOf(s.card.occasion);
  const waiting = s.view === 'open' && !s.opened;
  return h(
    'section',
    { class: `cover cover-${known(COVERS, s.card.cover)}${waiting ? ' cover-closed' : ''}` },
    h('div', { class: 'cover-emoji', 'aria-hidden': 'true' }, occasion.emoji),
    h('h1', { class: 'cover-title' }, s.card.title),
    s.card.note && s.view === 'sign' ? h('p', { class: 'cover-note' }, s.card.note) : null,
    waiting
      ? h(
          'p',
          {},
          h(
            'button',
            {
              class: 'btn primary big',
              type: 'button',
              onclick: () => {
                s.opened = true;
                track('card-open');
                render();
                document.getElementById('messages')?.focus();
              },
            },
            'Open your card',
          ),
        )
      : null,
    h(
      'p',
      { class: 'cover-count' },
      waiting && s.messages.length > 0
        ? `${signedCount(s.messages.length)} inside`
        : s.card.locked && s.view === 'sign'
          ? `${signedCount(s.messages.length)} · closed for signing`
          : signedCount(s.messages.length),
    ),
  );
}

function messageList(s: State): HTMLElement {
  const edits = store.keys(s.card.id).edits;
  const list = h('ol', { class: 'messages', id: 'messages', tabIndex: -1, 'aria-label': 'Messages on the card' });
  s.messages.forEach((m, i) => {
    const own = Boolean(edits[m.id]);
    const actions =
      s.view === 'sign' && (own || s.canManage)
        ? h(
            'div',
            { class: 'msg-actions no-print' },
            own ? h('span', { class: 'tag' }, 'Yours') : null,
            own && !s.card.locked
              ? h('button', { class: 'linklike', type: 'button', onclick: () => startEdit(m) }, 'Edit')
              : null,
            h('button', { class: 'linklike danger', type: 'button', onclick: () => void removeMessage(m) }, own ? 'Delete' : 'Remove'),
          )
        : null;
    list.append(
      h(
        'li',
        {
          class: `msg font-${known(FONTS, m.font)} ink-${known(COLORS, m.color)} tilt-${i % 4}`,
          style: `--i:${Math.min(i, 20)}`,
        },
        h('p', { class: 'msg-body', dir: 'auto' }, m.body),
        actions,
      ),
    );
  });
  return list;
}

function radioGroup(
  legend: string,
  name: 'font' | 'color',
  options: readonly { id: string; label: string }[],
  s: State,
): HTMLElement {
  return h(
    'fieldset',
    {},
    h('legend', {}, legend),
    h(
      'div',
      { class: 'choices' },
      ...options.map((o) =>
        h(
          'label',
          { class: name === 'font' ? `choice font-${o.id}` : `choice ink-${o.id}` },
          h('input', {
            type: 'radio',
            name,
            value: o.id,
            checked: s.draft[name] === o.id,
            onchange: () => {
              s.draft[name] = o.id;
              const box = document.getElementById('body');
              if (box) box.className = `font-${s.draft.font} ink-${s.draft.color}`;
            },
          }),
          h('span', {}, name === 'color' ? h('span', { class: 'ink-dot', 'aria-hidden': 'true' }) : null, o.label),
        ),
      ),
    ),
  );
}

function signForm(s: State): HTMLElement {
  const counter = h('span', { class: 'counter' }, `${countChars(s.draft.body)} / ${LIMITS.body}`);
  return h(
    'section',
    { class: 'panel sign no-print', 'aria-labelledby': 'sign-title' },
    h('h2', { id: 'sign-title' }, s.editing ? 'Edit your message' : 'Add your message'),
    h(
      'form',
      { onsubmit: (e: Event) => void submitMessage(e), noValidate: true },
      h('label', { htmlFor: 'body' }, 'Write your message and sign off however you like'),
      h('textarea', {
        id: 'body',
        class: `font-${s.draft.font} ink-${s.draft.color}`,
        rows: 5,
        maxLength: LIMITS.body,
        dir: 'auto',
        value: s.draft.body,
        placeholder: 'It was great working with you…',
        oninput: (e: Event) => {
          s.draft.body = (e.target as HTMLTextAreaElement).value;
          counter.textContent = `${countChars(s.draft.body)} / ${LIMITS.body}`;
        },
      }),
      h('div', { class: 'under-box' }, h('span', { class: 'small' }, 'Everyone with the link can read it.'), counter),
      radioGroup('Handwriting', 'font', FONTS, s),
      radioGroup('Ink', 'color', COLORS, s),
      h('p', { class: 'form-error', role: 'alert' }, s.formError),
      h(
        'div',
        { class: 'tools' },
        h(
          'button',
          { class: 'btn primary big', type: 'submit', disabled: s.busy },
          s.busy ? 'Saving…' : s.editing ? 'Save changes' : 'Sign the card',
        ),
        s.editing || s.signed
          ? h(
              'button',
              {
                class: 'btn',
                type: 'button',
                onclick: () => {
                  cancelEdit();
                  s.writing = false;
                  render();
                },
              },
              'Cancel',
            )
          : null,
      ),
    ),
  );
}

function thanksPanel(s: State): HTMLElement {
  return h(
    'section',
    { class: 'panel thanks no-print', id: 'thanks', tabIndex: -1 },
    h('h2', {}, 'Signed. Thank you!'),
    h('p', {}, 'Your message is on the card. You can edit or delete it from this device. Know someone who should sign too? Send them the link.'),
    h(
      'div',
      { class: 'tools' },
      h('button', { class: 'btn', type: 'button', onclick: () => void shareSignLink(false) }, "Copy the card's link"),
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          onclick: () => {
            s.writing = true;
            render();
            document.getElementById('body')?.focus();
          },
        },
        'Write another message',
      ),
    ),
    h('p', { class: 'small' }, 'Need a card for someone else? ', h('a', { href: BASE }, 'Start your own, free'), '.'),
  );
}

function render(): void {
  const s = state;
  if (!s) return;
  const waiting = s.view === 'open' && !s.opened;
  const parts: (HTMLElement | null)[] = [];
  if (s.canManage && s.view === 'sign') parts.push(organiserPanel(s));
  parts.push(cover(s));
  if (!waiting) {
    if (s.messages.length > 0) parts.push(messageList(s));
    else if (s.view === 'sign' && !s.card.locked) {
      parts.push(h('p', { class: 'empty' }, 'Nobody has signed yet. Be the first!'));
    }
    if (s.view === 'sign') {
      if (s.card.locked && !s.editing) {
        parts.push(h('p', { class: 'panel center no-print' }, errorText('locked')));
      } else if (s.writing || s.editing) parts.push(signForm(s));
      else parts.push(thanksPanel(s));
    }
    parts.push(
      h(
        'p',
        { class: 'card-foot small' },
        `This card and its messages are kept until ${formatDate(s.card.expiresAt)}, then deleted. `,
        h('span', { class: 'no-print' }, 'Made with Pass the Card: ', h('a', { href: BASE }, 'start your own free group card'), '.'),
      ),
    );
  }
  root.className = s.view === 'open' ? 'view-open' : 'view-sign';
  root.replaceChildren(...parts.filter((p): p is HTMLElement => p !== null));
}

window.addEventListener('hashchange', () => void start());
void start();
