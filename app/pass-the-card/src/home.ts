import './styles.css';
import { CARD_PATH, COVERS, LIMITS, OCCASIONS, countChars, errorText, occasionOf } from './lib';
import { ApiError, api, h, store, track } from './shared';

const form = document.getElementById('create-form') as HTMLFormElement | null;
const occasionBox = document.getElementById('occasions');
const coverBox = document.getElementById('covers');
const titleInput = document.getElementById('title') as HTMLInputElement | null;
const noteInput = document.getElementById('note') as HTMLTextAreaElement | null;
const preview = document.getElementById('preview');
const status = document.getElementById('create-status');
const submit = document.getElementById('create-submit') as HTMLButtonElement | null;

let coverTouched = false;

function selected(name: string): string {
  return (form?.querySelector(`input[name="${name}"]:checked`) as HTMLInputElement | null)?.value ?? '';
}

function updatePreview(): void {
  if (!preview || !titleInput) return;
  const occasion = occasionOf(selected('occasion'));
  titleInput.placeholder = occasion.example;
  preview.className = `cover cover-small cover-${selected('cover') || occasion.cover}`;
  preview.replaceChildren(
    h('div', { class: 'cover-emoji', 'aria-hidden': 'true' }, occasion.emoji),
    h('p', { class: 'cover-title' }, titleInput.value.trim() || occasion.example),
  );
}

function build(): void {
  if (!form || !occasionBox || !coverBox) return;
  OCCASIONS.forEach((o, i) => {
    occasionBox.append(
      h(
        'label',
        { class: 'chip' },
        h('input', { type: 'radio', name: 'occasion', value: o.id, checked: i === 0 }),
        h('span', {}, h('span', { 'aria-hidden': 'true' }, `${o.emoji} `), o.label),
      ),
    );
  });
  COVERS.forEach((c) => {
    coverBox.append(
      h(
        'label',
        { class: 'swatch', title: c.label },
        h('input', { type: 'radio', name: 'cover', value: c.id, checked: c.id === OCCASIONS[0].cover }),
        h('span', { class: `swatch-dot cover-${c.id}` }),
        h('span', { class: 'offscreen' }, c.label),
      ),
    );
  });

  occasionBox.addEventListener('change', () => {
    if (!coverTouched) {
      const wanted = occasionOf(selected('occasion')).cover;
      const radio = form.querySelector(`input[name="cover"][value="${wanted}"]`) as HTMLInputElement | null;
      if (radio) radio.checked = true;
    }
    updatePreview();
  });
  coverBox.addEventListener('change', () => {
    coverTouched = true;
    updatePreview();
  });
  titleInput?.addEventListener('input', updatePreview);
  form.addEventListener('submit', onSubmit);
  updatePreview();
}

async function onSubmit(event: Event): Promise<void> {
  event.preventDefault();
  if (!titleInput || !noteInput || !status || !submit) return;
  const title = titleInput.value.trim();
  if (!title) {
    status.textContent = 'Give the card a title first, for example "Good luck, Dana!"';
    titleInput.focus();
    return;
  }
  if (countChars(title) > LIMITS.title || countChars(noteInput.value) > LIMITS.note) {
    status.textContent = 'The title or the note is too long.';
    return;
  }
  submit.disabled = true;
  status.textContent = 'Making your card…';
  try {
    const card = await api<{ id: string; manageKey: string }>('POST', '/cards', {
      body: { occasion: selected('occasion'), cover: selected('cover'), title, note: noteInput.value.trim() },
    });
    store.setManage(card.id, card.manageKey);
    store.addMyCard({ id: card.id, title, at: Date.now() });
    try {
      sessionStorage.setItem('ptc.created', card.id);
    } catch {
      // The card page then simply skips the "just created" greeting.
    }
    track('card-create');
    location.href = `${CARD_PATH}#${card.id}`;
  } catch (e) {
    status.textContent = errorText(e instanceof ApiError ? e.code : 'unavailable');
    submit.disabled = false;
  }
}

function showMyCards(): void {
  const box = document.getElementById('my-cards');
  const cards = store.myCards();
  if (!box || cards.length === 0) return;
  box.hidden = false;
  const list = h('ul', { class: 'my-cards' });
  for (const c of cards) {
    list.append(h('li', {}, h('a', { href: `${CARD_PATH}#${c.id}` }, c.title || 'Untitled card')));
  }
  box.append(list);
}

build();
showMyCards();
