import config from '../../site.config.mjs';
const root = document.documentElement;
const themeButton = document.querySelector<HTMLButtonElement>('#theme-toggle');
const motionButton = document.querySelector<HTMLButtonElement>('#still-toggle');
const hasFilm = document.querySelector('#film') !== null;
const menu = document.querySelector<HTMLDetailsElement>('.mobile-menu');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const darkScheme = matchMedia('(prefers-color-scheme: dark)');
const themeKey = config.slug + '-theme';
const motionKey = config.slug + '-still';
const playButtons = document.querySelectorAll<HTMLButtonElement>('[data-play-motion]');
// '1' pauses, '0' plays, null follows the system setting.
let motion: string | null = null;
try { motion = localStorage.getItem(motionKey); } catch { /* Follow the system. */ }
let filmPaused = false;
try { filmPaused = localStorage.getItem(config.slug + '-film') === 'paused'; } catch {}

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* Keep the choice for this page. */ }
}

function nextTheme() {
  if (root.dataset.theme === 'light') return 'dark';
  if (root.dataset.theme === 'dark') return 'system';
  return 'light';
}

function showTheme() {
  const current = root.dataset.theme ?? 'system';
  const label = `Theme: ${current}. Switch to ${nextTheme()} theme`;
  if (themeButton) {
    themeButton.hidden = false;
    themeButton.setAttribute('aria-label', label);
    themeButton.title = label;
  }
  const dark = current === 'dark' || (current === 'system' && darkScheme.matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? config.palette.dark.paper : config.palette.light.paper);
}

function stopsReducedFilm(still: boolean) {
  return hasFilm && still && motion !== '1' && !filmPaused;
}

function labelMotion(still: boolean) {
  if (!motionButton) return;
  let action = 'Pause motion';
  let label = hasFilm && !filmPaused ? 'Pause motion and film' : 'Pause motion on this page';
  if (stopsReducedFilm(still)) {
    action = 'Pause film';
    label = 'Pause film from header';
  } else if (motion === '1' && hasFilm && !filmPaused) {
    action = reduced.matches ? 'Resume film' : 'Resume motion';
    label = reduced.matches ? 'Resume film from header' : 'Resume motion and film';
  } else if (still) {
    action = 'Enable motion';
    label = 'Enable motion on this page';
  }
  motionButton.hidden = false;
  motionButton.textContent = action;
  motionButton.setAttribute('aria-label', label);
}

function showMotion() {
  const paused = motion === '1';
  const still = paused || (motion !== '0' && reduced.matches);
  root.toggleAttribute('data-still', still);
  root.toggleAttribute('data-motion', motion === '0');
  for (const button of playButtons) button.hidden = !still;
  labelMotion(still);
  document.dispatchEvent(new CustomEvent('site:still', {detail: {still, paused}}));
}

themeButton?.addEventListener('click', () => {
  const choice = nextTheme();
  if (choice === 'system') delete root.dataset.theme;
  else root.dataset.theme = choice;
  store(themeKey, choice === 'system' ? null : choice);
  showTheme();
});

function setMotion(play: boolean) {
  motion = play ? (reduced.matches ? '0' : null) : '1';
  store(motionKey, motion);
  showMotion();
}
motionButton?.addEventListener('click', () => {
  const still = root.hasAttribute('data-still');
  if (motion === '1' && hasFilm && !filmPaused && reduced.matches) {
    motion = null;
    store(motionKey, motion);
    showMotion();
  } else {
    setMotion(still && !stopsReducedFilm(still));
  }
});
playButtons.forEach(button => button.addEventListener('click', () => {
  setMotion(true);
  motionButton?.focus({ preventScroll: true });
}));

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu?.open) {
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }
});
document.addEventListener('click', event => {
  if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
});
matchMedia('(min-width: 860px)').addEventListener('change', () => {
  if (menu) menu.open = false;
});
darkScheme.addEventListener('change', showTheme);
reduced.addEventListener('change', showMotion);
document.addEventListener('site:film-pause', (event) => {
  filmPaused = (event as CustomEvent<boolean>).detail;
  labelMotion(root.hasAttribute('data-still'));
});
showTheme();
showMotion();

const notes = document.querySelectorAll<HTMLDetailsElement>('details[data-reading-note]');
if (notes.length) {
  const margin = matchMedia('(min-width: 760px)');
  const syncNotes = () => {
    for (const note of notes) note.open = margin.matches;
  };
  syncNotes();
  margin.addEventListener('change', syncNotes);
  let previouslyOpen: boolean[] = [];
  window.addEventListener('beforeprint', () => {
    previouslyOpen = Array.from(notes, note => note.open);
    notes.forEach(note => { note.open = true; });
  });
  window.addEventListener('afterprint', () => {
    notes.forEach((note, index) => { note.open = previouslyOpen[index] ?? margin.matches; });
  });
}

