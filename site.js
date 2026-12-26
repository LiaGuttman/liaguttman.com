// Makes the bird a button. The game itself is only downloaded when someone taps it.
import { start, pause, resume } from './life.js?v=2';

const hero = document.querySelector('.hero');
const button = document.createElement('button');
button.type = 'button';
button.className = 'bird-button';
button.setAttribute('aria-label', 'Tap the bird');
hero.append(button);
document.getElementById('hint').removeAttribute('display');

let loading = false;
button.addEventListener('click', async () => {
  if (loading) return;
  loading = true;
  try {
    const { play } = await import('./game.js');
    play(hero, button, pause(), resume);
  } finally {
    loading = false;
  }
});

start(button);

// The address opens a mail app only where one is set up, so it can also be copied.
const email = document.querySelector('.email');
const copy = document.createElement('button');
copy.type = 'button';
copy.className = 'copy';
copy.textContent = 'Copy';
copy.setAttribute('aria-label', 'Copy email address');
copy.setAttribute('aria-live', 'polite');
copy.addEventListener('click', async () => {
  let copied = true;
  try {
    await navigator.clipboard.writeText(email.textContent);
  } catch {
    // Older way, which also leaves the address selected if copying is blocked.
    getSelection().selectAllChildren(email);
    copied = document.execCommand('copy');
  }
  if (!copied) return;
  copy.textContent = 'Copied';
  copy.setAttribute('aria-label', 'Email address copied');
  setTimeout(() => {
    copy.textContent = 'Copy';
    copy.setAttribute('aria-label', 'Copy email address');
  }, 2000);
});
email.after(copy);
