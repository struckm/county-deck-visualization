const query = new URLSearchParams(location.search);
const root = document.getElementById('root');
const intro = document.querySelector('.intro-overlay');
const classic = query.get('view') === 'classic' || query.has('metric');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const reveal = Promise.race([
  intro.querySelector('img').decode().catch(() => {}),
  delay(1200),
]).then(() => {
  intro.classList.add('ready');
  return delay(classic ? 3000 : 1100);
});

function dismissIntro() {
  intro.classList.add('leaving');
  setTimeout(() => intro.remove(), 700);
}

if (classic) {
  reveal.then(dismissIntro);
  import('./main.ts');
} else {
  root.textContent = 'Loading Atlellan…';
  import('./atlas/atlas.js')
    .then(({startAtlas}) => startAtlas(root))
    .then(() => reveal)
    .then(dismissIntro)
    .catch((error) => {
      intro.remove();
      console.error(error);
      root.innerHTML =
        'Could not load the atlas. <a href="?view=classic">Open classic map</a>';
    });
}
