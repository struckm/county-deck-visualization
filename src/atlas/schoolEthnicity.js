const states = {'06': 'ca', '12': 'fl', '36': 'ny', '48': 'tx'};
const datasets = new Map();
const sources = 'https://educationdata.urban.org/documentation/schools.html';
const yearLabel = y => y + '–' + String(y + 1).slice(-2);
const number = n => n == null || n < 0 ? n === -3 ? 'Suppressed' : '—' : n.toLocaleString('en-US');

export function enrollmentTable(values, groups) {
  if (!values) return '<p>No NCES enrollment report for this school and year.</p>';
  const total = values[8];
  const complete = values.every(n => n != null && n >= 0);
  const mismatch = complete && values.slice(0, 8).reduce((sum, n) => sum + n, 0) !== total;
  const rows = groups.map((label, i) => ({label, n: values[i]}))
    .sort((a, b) => (b.n ?? -Infinity) - (a.n ?? -Infinity));
  return '<table><thead><tr><th>Group</th><th>Students</th><th>Share</th></tr></thead><tbody>' +
    rows.map(({label, n}) => {
      const pct = n >= 0 && n != null && total > 0 ? n * 100 / total : null;
      const share = pct == null ? '—' : pct > 0 && pct < 0.1 ? '&lt;0.1%' : pct.toFixed(1) + '%';
      return '<tr><th scope="row">' + label + '</th><td>' + number(n) + '</td><td>' + share + '</td></tr>';
    }).join('') + '</tbody><tfoot><tr><th>Total</th><td>' + number(total) +
    '</td><td></td></tr></tfoot></table>' +
    (mismatch ? '<p class="muted">Reported category counts do not sum to the published total.</p>' : '');
}

export function schoolEthnicityPanel(school, year) {
  if (!school.id.startsWith('N') || !states[school.county.slice(0, 2)]) return '';
  return '<section class="cps school-ethnicity" data-school="' + school.id +
    '" data-state="' + states[school.county.slice(0, 2)] + '" data-year="' + (2017 + year) +
    '"><small>Race &amp; ethnicity</small><div class="enrollment-content" aria-live="polite">Loading enrollment…</div>' +
    '<p class="muted"><a href="' + sources + '" target="_blank" rel="noopener">NCES Common Core of Data via Urban Institute</a>' +
    ' · Fall enrollment, all grades. Year applies to this table only. Scores above are schoolwide. ' +
    'Dashes indicate missing or not applicable records; suppressed counts are labeled. Shares use reported total enrollment. Rounding may affect totals.</p></section>';
}

async function dataset(state) {
  if (!datasets.has(state)) {
    const request = fetch('/data/school-ethnicity-' + state + '.json').then(response => {
      if (!response.ok) throw new Error('Enrollment returned HTTP ' + response.status);
      return response.json();
    }).catch(error => { datasets.delete(state); throw error; });
    datasets.set(state, request);
  }
  return datasets.get(state);
}

export async function hydrateSchoolEthnicity(root) {
  const section = root.querySelector('.school-ethnicity');
  if (!section) return;
  const content = section.querySelector('.enrollment-content');
  try {
    const data = await dataset(section.dataset.state);
    if (!section.isConnected) return;
    const requested = Number(section.dataset.year);
    const selected = data.years.includes(requested) ? requested : data.years.at(-1);
    content.innerHTML = '<label>Enrollment year <select aria-label="School enrollment year">' +
      data.years.map(y => '<option value="' + y + '"' + (y === selected ? ' selected' : '') + '>' +
        yearLabel(y) + '</option>').join('') + '</select></label><div class="enrollment-table">' +
      enrollmentTable(data.schools[section.dataset.school]?.[selected], data.groups) + '</div>';
  } catch {
    if (section.isConnected) content.innerHTML = '<p>Enrollment data could not be loaded. Reopen this school to retry.</p>';
  }
}

export async function changeSchoolEthnicityYear({target}) {
  if (!target.matches('.school-ethnicity select')) return;
  const section = target.closest('.school-ethnicity');
  const data = await dataset(section.dataset.state);
  if (!section.isConnected) return;
  section.querySelector('.enrollment-table').innerHTML =
    enrollmentTable(data.schools[section.dataset.school]?.[target.value], data.groups);
}
