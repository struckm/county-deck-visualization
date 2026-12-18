const query = new URLSearchParams(location.search);
const root = document.getElementById('root');
if (query.get('view') === 'classic' || query.has('metric')) {
  import('./main.ts');
} else {
  document.querySelector('.intro-overlay')?.remove();
  root.textContent = 'Loading Atlellan…';
  import('./atlas/atlas.js')
    .then(({startAtlas}) => startAtlas(root))
    .catch((error) => {
      console.error(error);
      root.innerHTML =
        'Could not load the atlas. <a href="?view=classic">Open classic map</a>';
    });
}
