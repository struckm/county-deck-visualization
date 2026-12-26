let rosterRequest;
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const money = value => value == null ? '—' : '$' + value.toLocaleString('en-US', {
  minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  maximumFractionDigits: 2,
});
const dateLabel = value => new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
}).format(new Date(value + 'T00:00:00Z'));

export function payPeople(records) {
  const positions = new Set(records.map(r => r.position));
  const multiple = positions.size < records.length;
  return (multiple ? '<p class="pay-notice">The source lists multiple people for the same position. ' +
    'Entries are shown as published and should not be added together.</p>' : '') +
    records.map(record => {
      const combined = record.salary == null || record.benefits == null ? null : record.salary + record.benefits;
      return '<article class="pay-person"><h4>' + escape(record.name) + '</h4><p>' +
        escape(record.title) + ' · ' + escape(record.department) +
        (record.fte != null && record.fte !== 1 ? ' · Full-time equivalent: ' + escape(record.fte) : '') +
        '</p><dl class="pay-amounts">' +
        [['Annual salary', record.salary], ['Annual benefit cost', record.benefits], ['Salary + benefits', combined]]
          .map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + money(value) + '</dd></div>').join('') +
        '</dl></article>';
    }).join('');
}

export function paySnapshot(snapshot, view, schoolId) {
  if (!snapshot) return '<p>No CPS salary snapshot is available for this year.</p>';
  let body = '<p class="pay-date">Snapshot: <time datetime="' + escape(snapshot.date) + '">' +
    dateLabel(snapshot.date) + '</time></p>';
  if (view === 'school') {
    const records = snapshot.schools[schoolId] || [];
    body += records.length ? payPeople(records) : '<p>No named principal record is matched to this school in this snapshot.</p>';
    body += '<p class="muted">CPS-employed principals only. Charter-operator employees may be absent.</p>' +
      '<button class="pay-district-link" data-action="leadershipPay()">View CPS district leadership →</button>';
  } else {
    body += '<h3>District executives</h3>' + (snapshot.district.length ? payPeople(snapshot.district) :
      '<p>No named district executive records in this snapshot.</p>') +
      '<h3>Network leadership</h3>' + (snapshot.network.length ? payPeople(snapshot.network) :
        '<p>No named network leadership records in this snapshot.</p>') +
      (snapshot.unmatchedPrincipals?.length ? '<details class="pay-unmatched"><summary>Other principal records (' +
        snapshot.unmatchedPrincipals.length + ')</summary><p>These records could not be linked to one school in the atlas. ' +
        'Departments are shown as listed in the roster.</p>' + payPeople(snapshot.unmatchedPrincipals) + '</details>' : '');
  }
  return body + '<p class="pay-source"><a href="' + escape(snapshot.url) +
    '" target="_blank" rel="noopener">CPS salary roster · ' + dateLabel(snapshot.date) +
    '</a> · <a href="https://www.cps.edu/about/finance/employee-position-files/" target="_blank" rel="noopener">Archives</a>' +
    '<br>Named, filled positions only. Annual salary and benefit cost are snapshot amounts, not actual annual earnings. ' +
    'Missing amounts are shown as dashes. Year selection applies only to this section.</p>';
}

function shell(view, schoolId = '') {
  return '<section class="cps-pay" data-pay-view="' + view + '" data-school="' + escape(schoolId) + '">' +
    (view === 'school' ? '<h3>Principal pay &amp; benefits</h3>' :
      '<h2>CPS leadership pay &amp; benefits</h2><p>Chicago Public Schools district executives and network leaders. Position titles are shown as published.</p>') +
    '<label>Roster year <select aria-label="' + (view === 'school' ? 'Principal salary year' : 'CPS leadership salary year') +
    '" disabled><option>Loading…</option></select></label>' +
    '<div class="pay-data" aria-live="polite">Loading CPS salary roster…</div></section>';
}

export function principalPayPanel(school) {
  return /^\d{6}$/.test(school.id) && school.county === '17031' ? shell('school', school.id) : '';
}

export function districtPayPanel() {
  return shell('district');
}

async function loadRoster() {
  if (!rosterRequest) {
    rosterRequest = fetch('/data/cps-leadership-pay.json').then(response => {
      if (!response.ok) throw new Error('CPS salary roster returned HTTP ' + response.status);
      return response.json();
    }).catch(error => { rosterRequest = undefined; throw error; });
  }
  return rosterRequest;
}

export async function hydrateCpsPay(root) {
  const sections = [...root.querySelectorAll('.cps-pay')];
  if (!sections.length) return;
  try {
    const data = await loadRoster();
    for (const section of sections) {
      if (!section.isConnected) continue;
      const select = section.querySelector('select');
      const years = [...data.years].sort((a, b) => b - a);
      select.innerHTML = years.map(y => '<option value="' + y + '">' + y + '</option>').join('');
      select.value = String(years[0]);
      select.disabled = false;
      section.querySelector('.pay-data').innerHTML = paySnapshot(data.snapshots[years[0]],
        section.dataset.payView, section.dataset.school);
    }
  } catch {
    for (const section of sections) {
      if (!section.isConnected) continue;
      section.querySelector('select').innerHTML = '<option>Unavailable</option>';
      section.querySelector('.pay-data').innerHTML =
        '<p>The CPS salary roster could not be loaded. Reopen this view to retry.</p>';
    }
  }
}

export async function changeCpsPayYear({target}) {
  if (!target.matches('.cps-pay select')) return;
  const section = target.closest('.cps-pay');
  const data = await loadRoster();
  if (!section.isConnected) return;
  section.querySelector('.pay-data').innerHTML = paySnapshot(data.snapshots[target.value],
    section.dataset.payView, section.dataset.school);
}
