const states = {NY:'New York', CA:'California', FL:'Florida', TX:'Texas'};
const prefixes = {'36':'NY','06':'CA','12':'FL','48':'TX'};
const requests = new Map();
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const money = value => value == null ? 'Not reported' : '$' + value.toLocaleString('en-US', {
  minimumFractionDigits:Number.isInteger(value)?0:2,maximumFractionDigits:2,
});

export function statePayPeople(records, sources) {
  return records.map(r => {
    const source = sources[r.source];
    const combined = r.pay == null || r.benefits == null ? null : r.pay + r.benefits;
    return '<article class="pay-person"><h4>' + esc(r.name || r.title) + '</h4><p>' +
      (r.name ? esc(r.title) : 'Employee name not published') + ' · ' + esc(r.department) + '</p>' +
      '<p class="pay-period">' + esc(source.period) + '</p><dl class="pay-amounts">' +
      [[r.payLabel,r.pay],[r.benefitLabel,r.benefits],['Pay + benefits',combined]].map(([label,value]) =>
        '<div><dt>' + esc(label) + '</dt><dd>' + money(value) + '</dd></div>').join('') + '</dl>' +
      (r.other != null && r.other !== 0 ? '<p>Other remuneration: ' + money(r.other) + ' (separate from pay + benefits)</p>' : '') +
      (r.extra ? '<p>' + esc(r.extra.label) + ': ' + money(r.extra.value) + ' (not benefits)</p>' : '') +
      (r.fte != null && r.fte !== 1 ? '<p>Full-time equivalent: ' + esc(r.fte) + '</p>' : '') +
      (r.status ? '<p>Reported status: ' + esc(r.status) + '</p>' : '') +
      '<p class="pay-source"><a href="' + esc(source.url) + '" target="_blank" rel="noopener">' +
      esc(source.label) + '</a> · Record ' + esc(r.sourceRow) + '</p></article>';
  }).join('');
}

export function statePayNotes(data, year, records = []) {
  const ids = new Set(records.map(r=>r.source));
  const sources = Object.entries(data.sources).filter(([id,s]) => ids.size ? ids.has(id) : s.year === Number(year) || s.year == null);
  return '<div class="pay-source">' + sources.map(([,s]) => '<p><a href="' + esc(s.url) +
    '" target="_blank" rel="noopener">' + esc(s.label) + '</a><br>' + esc(s.notes) + '</p>').join('') +
    '<p>Only individual records or single-position disclosures are included. No averages or estimated benefits. ' +
    'Pay + benefits is shown only when both amounts are reported. Reporting periods differ by source and are shown on each record. ' +
    'Year selection applies only to this pay section.</p></div>';
}

export function schoolStatePayContent(data, schoolId, year) {
  const key = data.schoolDistricts[schoolId];
  const district = data.districts[key];
  const rows = district?.history[year]?.principals || [];
  const matched = rows.filter(r=>r.schoolId === schoolId);
  let html = matched.length ? statePayPeople(matched,data.sources) :
    '<p>No individual principal pay record is linked to this school for the selected year.</p>';
  html += district ? '<p class="muted">District: ' + esc(district.name) + '</p>' :
    '<p class="muted">No unambiguous payroll district match is available for this school.</p>';
  if (rows.length && !matched.length) html += '<p class="muted">District principal records are available, but do not identify this school’s principal.</p>';
  html += '<button class="pay-district-link" data-action="leadershipPay(\'' + esc(schoolId) +
    '\')">View district pay records →</button>';
  return html + statePayNotes(data,year,matched);
}

export function districtStatePayContent(data, key, year, kind, query = '', limit = 50) {
  const district = data.districts[key];
  if (!district) return '<p>No payroll district is matched to the selected school. Choose a district to browse its records independently.</p>' + statePayNotes(data,year);
  const records = district.history[year]?.[kind] || [];
  const term=query.trim().toLocaleLowerCase('en-US');
  const filtered=term ? records.filter(r=>[r.name,r.title,r.department].some(v=>String(v||'').toLocaleLowerCase('en-US').includes(term))) : records;
  let html='<h3>' + esc(district?.name || 'District coverage') + '</h3>';
  if (kind==='principals') html += '<p class="muted">District-reported individual principal positions. School assignments are shown only when explicitly matched.</p>';
  if (!records.length) html += '<p>No individual ' + (kind==='principals'?'principal':'district leadership') + ' records have been imported for this district and year.</p>';
  else if (!filtered.length) html += '<p>No matching people or positions. Try a different search.</p>';
  else html += '<p class="muted">' + filtered.length.toLocaleString('en-US') + (filtered.length===1 ? ' record' : ' records') +
    (filtered.length>limit ? ' · Showing ' + limit : '') + '</p>' + statePayPeople(filtered.slice(0,limit),data.sources) +
    (filtered.length>limit ? '<button data-pay-more class="pay-district-link">Show 50 more records</button>' : '');
  return html + statePayNotes(data,year,filtered);
}

function shell(state, schoolId, mode) {
  if (!states[state]) return '';
  const district = mode==='district';
  return '<section class="state-pay" data-state="' + state.toLowerCase() + '" data-school="' + esc(schoolId) +
    '" data-mode="' + mode + '" data-limit="50">' +
    (district ? '<h2>' + states[state] + ' leadership pay &amp; benefits</h2>' : '<h3>Principal pay &amp; benefits</h3>') +
    '<p class="pay-coverage">Loading individual pay records…</p>' +
    (district ? '<label>District <select class="pay-district" aria-label="Pay district" disabled><option>Loading…</option></select></label>' : '') +
    '<label>Reporting year <select class="pay-year" aria-label="' +
    (district?'District leadership pay year':'Principal pay year') + '" disabled><option>Loading…</option></select></label>' +
    (district ? '<label>Records <select class="pay-kind" aria-label="Leadership record type"><option value="leaders">District leaders</option>' +
      '<option value="principals">Principals — district records</option></select></label><label class="pay-search-label">' +
      'Find a person or position <input class="pay-search" type="search" aria-label="Find pay records" placeholder="Name, position or department"></label>' : '') +
    '<div class="pay-data" aria-live="polite">Loading…</div></section>';
}

export function statePrincipalPayPanel(school) {
  const state=prefixes[school.county.slice(0,2)];
  return state && school.id.startsWith('N') ? shell(state,school.id,'school') : '';
}
export function stateDistrictPayPanel(state, schoolId = '') {return shell(state,schoolId,'district');}

async function load(state) {
  if (!requests.has(state)) requests.set(state,fetch('/data/leadership-pay-'+state+'.json').then(r=>{
    if (!r.ok) throw new Error('Pay records returned HTTP '+r.status);
    return r.json();
  }).catch(e=>{requests.delete(state);throw e;}));
  return requests.get(state);
}

function render(section,data) {
  const year=section.querySelector('.pay-year').value;
  section.querySelector('.pay-data').innerHTML=section.dataset.mode==='school' ?
    schoolStatePayContent(data,section.dataset.school,year) : districtStatePayContent(data,
      section.querySelector('.pay-district').value,year,section.querySelector('.pay-kind').value,
      section.querySelector('.pay-search').value,Number(section.dataset.limit));
}

function setYears(section,data,preferred) {
  const key=section.dataset.mode==='district' ? section.querySelector('.pay-district').value : data.schoolDistricts[section.dataset.school];
  const years=(key && data.districts[key] ? Object.keys(data.districts[key].history).map(Number) : [...data.years]).sort((a,b)=>b-a);
  const select=section.querySelector('.pay-year');
  select.innerHTML=years.length ? years.map(y=>'<option value="'+y+'">'+y+'</option>').join('') : '<option value="">No individual records</option>';
  select.value=years.length ? String(years.includes(Number(preferred)) ? Number(preferred) : years[0]) : '';
  select.disabled=!years.length;
}

export async function hydrateStatePay(root) {
  await Promise.all([...root.querySelectorAll('.state-pay')].map(async section=>{
    try {
      const data=await load(section.dataset.state);
      if (!section.isConnected) return;
      section.querySelector('.pay-coverage').textContent=data.coverageNote;
      if (section.dataset.mode==='district') {
        const select=section.querySelector('.pay-district');
        const entries=Object.entries(data.districts).sort((a,b)=>a[1].name.localeCompare(b[1].name));
        select.innerHTML=entries.map(([id,d])=>'<option value="'+esc(id)+'">'+esc(d.name)+'</option>').join('');
        select.disabled=!entries.length;
        const matched=data.schoolDistricts[section.dataset.school];
        if (matched) select.value=matched;
        else if (section.dataset.school) {
          select.innerHTML='<option value="">Choose a district — no school match</option>'+select.innerHTML;
          select.value='';
        }
      }
      setYears(section,data);
      render(section,data);
    } catch {
      if (!section.isConnected) return;
      section.querySelector('.pay-coverage').textContent='Individual pay records could not be loaded.';
      section.querySelector('.pay-year').innerHTML='<option>Unavailable</option>';
      section.querySelector('.pay-data').innerHTML='<p>Reopen this pay view to retry.</p>';
    }
  }));
}

export async function changeStatePay({target}) {
  if (!target.matches('.state-pay select, .state-pay .pay-search')) return;
  const section=target.closest('.state-pay');
  const data=await load(section.dataset.state);
  if (!section.isConnected) return;
  section.dataset.limit='50';
  if (target.matches('.pay-district')) setYears(section,data,section.querySelector('.pay-year').value);
  render(section,data);
}
export async function moreStatePay({target}) {
  const button=target.closest('[data-pay-more]');
  if (!button) return;
  const section=button.closest('.state-pay');
  const data=await load(section.dataset.state);
  if (!section.isConnected) return;
  section.dataset.limit=String(Number(section.dataset.limit)+50);
  render(section,data);
}
