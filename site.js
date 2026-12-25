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
