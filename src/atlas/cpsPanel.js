import counts from './cpsCounts.json';

const groups = [
  'Hispanic / Latinx', 'Black / African American', 'White', 'Asian',
  'Multiracial', 'Native American / Alaskan', 'Hawaiian / Pacific Islander',
  'Middle Eastern / North African', 'Asian / Pacific Islander (retired)', 'Not available',
];
const years = Array.from({length: 10}, (_, i) => (2017 + i) + '–' + (18 + i));

function breakdown(values) {
  if (!values) return '<p>No CPS enrollment report for this year.</p>';
  const total = values.reduce((sum, n) => sum + (n ?? 0), 0);
  const rows = values.map((n, i) => ({n, label: groups[i]}))
    .filter(({n}) => n != null).sort((a, b) => b.n - a.n);
  return '<table><thead><tr><th>Group</th><th>Students</th><th>Share</th></tr></thead><tbody>' +
    rows.map(({n, label}) => {
      const pct = total ? n * 100 / total : 0;
      const share = !total ? '—' : pct > 0 && pct < 0.1 ? '&lt;0.1%' : pct.toFixed(1) + '%';
      return '<tr><th scope="row">' + label + '</th><td>' + n.toLocaleString('en-US') +
        '</td><td>' + share + '</td></tr>';
    }).join('') + '</tbody><tfoot><tr><th>Total</th><td>' +
    total.toLocaleString('en-US') + '</td><td></td></tr></tfoot></table>';
}

export function cpsPanel(id, year) {
  if (!Object.hasOwn(counts, id)) return '';
  return '<section class="cps" data-school="' + id + '"><small>Race &amp; ethnicity</small>' +
    '<label>Enrollment year <select aria-label="CPS enrollment year">' +
    years.map((y, j) => '<option value="' + j + '"' + (year === j ? ' selected' : '') +
      '>' + y + '</option>').join('') + '</select></label><div aria-live="polite">' +
    breakdown(counts[id][year]) + '</div><p class="muted">' +
    '<a href="https://www.cps.edu/about/district-data/demographics/" target="_blank" rel="noopener">CPS 20th-day enrollment</a> · Year applies to this table only. Scores above are schoolwide.</p></section>';
}

export function changeCpsYear({target}) {
  if (!target.matches('.cps:not(.school-ethnicity) select')) return;
  const section = target.closest('.cps');
  section.querySelector('[aria-live]').innerHTML =
    breakdown(counts[section.dataset.school][Number(target.value)]);
}
