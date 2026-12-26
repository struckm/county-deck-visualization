import {statePrincipalPayPanel, stateDistrictPayPanel, hydrateStatePay, changeStatePay, moreStatePay} from './statePay';
import {principalPayPanel, districtPayPanel, hydrateCpsPay, changeCpsPayYear} from './cpsPay';
import {schoolEthnicityPanel, hydrateSchoolEthnicity, changeSchoolEthnicityYear} from './schoolEthnicity';
import {cpsPanel, changeCpsYear} from './cpsPanel';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {MapboxOverlay} from '@deck.gl/mapbox';
import {
  GeoJsonLayer,
  TextLayer,
  ColumnLayer,
  ScatterplotLayer,
} from '@deck.gl/layers';
import {loadAtlas} from './loadAtlas';
import layoutHTML from './layout.html?raw';
import './atlas.css';

export async function startAtlas(root) {
  const {counties, states, schools, meta, style, areas} = await loadAtlas();
  root.innerHTML = layoutHTML;

  const $ = (id) => document.getElementById(id),
    mobile = () => innerWidth <= 820,
    fmt = (n) =>
      n == null
        ? '—'
        : Number(n).toLocaleString('en-US', {maximumFractionDigits: 1}),
    short = (n) =>
      Intl.NumberFormat('en-US', {
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(n),
    safe = (t) =>
      String(t)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
  const icons = [
    'M3 4l6-2 6 3 6-2v17l-6 2-6-3-6 2z M9 2v17M15 5v17',
    'M16 21v-2a6 6 0 0 0-12 0v2M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M18 5q5 4 0 7M18 15q4 1 4 6',
    'M3 9h18L12 3zM5 12v6M12 12v6M19 12v6M2 21h20',
    'M2 8l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 8v8',
    'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
    'M12 2l8 4v6q0 6-8 10-8-4-8-10V6zM8 11l3 3 5-6',
    'M3 3h14v17H3zM7 8h6M7 12h6M7 16h4M17 6h4v14h-4',
  ];
  const titles = [
      'Atlas',
      'People',
      'Money',
      'Schools',
      'Health',
      'Crime',
      'Research',
    ],
    metrics = [
      'Population',
      'PPP approvals',
      'Medicaid paid',
      'Medicaid enrollment',
      'Reported offenses',
      'H-1B placements',
    ],
    money = [1, 2],
    mapColor = [
      '#213444',
      '#27505d',
      '#28726f',
      '#439788',
      '#5fb6a2',
      '#83d3bd',
      '#b5f2dc',
    ],
    hex = (x) =>
      x
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16)),
    gray = '#8b9aa8';
  const schoolNames = {
    get cost() {
      return state === 'TX' ? 'Direct spending per pupil' : 'Spending per pupil';
    },
    en: 'Enrollment',
    staff: 'Filled staff FTE',
    use: 'Building use',
    math: 'Math',
    ela: 'English',
    science: 'Science',
    change: 'Enrollment change',
  };
  const years = Array.from({length: 10}, (_, i) => 2017 + i + '–' + (18 + i)),
    pos = (s) => [s.p[1], s.p[0]],
    find = (id) => schools.find((d) => d.id == id),
    geo = (k) => counties.find((d) => d.properties.GEOID == k);
  let metric = 0,
    tab = 0,
    local = false,
    city = 'USA',
    selection = null,
    height = 'cost',
    color = 'use',
    year = 8,
    timer = null,
    online = false,
    cut = [],
    countyScope = '';
  const regions = {
    IL: {name: 'Illinois', prefix: '17', last: 8},
    NY: {name: 'New York', prefix: '36', last: 7},
    CA: {name: 'California', prefix: '06', last: 7},
    FL: {name: 'Florida', prefix: '12', last: 7},
    TX: {name: 'Texas', prefix: '48', last: 7},
  };
  const codes = Object.keys(regions);
  const regionFor = (id) => codes.find(k => id.startsWith(regions[k].prefix));
  const supported = counties.filter(f => codes.includes(f.properties.STUSPS));
  const byCounty = new Map(supported.map(f => [f.properties.GEOID, []]));
  for (const s of schools) byCounty.get(s.county).push(s);
  for (const k of codes) {
    regions[k].rows = schools.filter(d => d.county.startsWith(regions[k].prefix));
    regions[k].counties = supported.filter(f => f.properties.STUSPS === k);
  }
  let state = 'IL';
  function activate(k) {
    if (state !== k) {
      if (year >= regions[state].last || year > regions[k].last) year = regions[k].last;
      state = k;
    }
    if (k !== 'IL') {
      if (height === 'staff') height = 'cost';
      if (color === 'use') color = 'math';
    }
    $('slider').max = regions[k].last;
    $('ticks').innerHTML = years.slice(1, regions[k].last + 1)
      .map(y => '<span>' + y.slice(0, 4) + '</span>').join('');
  }
  let summaryMetric = null;
  // Only an explicit statewide overview opens the county summary.
  // Once school markers appear, zooming out must keep the active profile.
  let countySummary = false;
  const grouped = () => countySummary;
  const currentRows = () =>
    countyScope
      ? byCounty.get(countyScope)
      : ['Chicago', 'Roselle'].includes(city)
        ? regions.IL.rows.filter(s => s.city === city)
        : regions[state].rows;
  function totals(id) {
    const rows = byCounty.get(id);
    const values = rows
      .map((s) => value(s, summaryMetric || height))
      .filter((v) => v != null)
      .sort((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    const median = values.length
      ? (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2
      : null;
    return {count: values.length, median};
  }
  const map = new maplibregl.Map({
    container: 'map',
    center: [-98.4, 38.1],
    zoom: 3,
    minZoom: 1,
    maxPitch: 70,
    style: {
      version: 8,
      sources: {areas: {type: 'geojson', data: areas}},
      layers: [
        {
          id: 'base',
          type: 'background',
          paint: {'background-color': '#0b151e'},
        },
        {
          id: 'areas',
          type: 'line',
          source: 'areas',
          paint: {'line-color': '#354851'},
        },
      ],
    },
  });
  const name = (f) => f.properties.NAMELSAD + ', ' + f.properties.STUSPS,
    cv = (v, j = metric) =>
      v == null ? '—' : money.includes(j) ? '$' + fmt(Math.round(v)) : fmt(v);
  function value(d, k, j = year) {
    if (['math', 'ela', 'science'].includes(k)) {
      let v = d.tests[j]?.[{math: 1, ela: 0, science: 2}[k]];
      return typeof v === 'number' ? v : null;
    }
    if (k === 'change')
      return +d.en[2] && d.en[j] !== '' ? 100 * (+d.en[j] / d.en[2] - 1) : null;
    let v = parseFloat(d[k]?.[j]);
    return Number.isFinite(v) ? v : null;
  }
  function unit(v, k) {
    return v == null
      ? '—'
      : k === 'cost'
        ? '$' + fmt(Math.round(v))
        : fmt(v) + (['en', 'staff'].includes(k) ? '' : '%');
  }
  function tip(d) {
    if (!d) return null;
    if (d.properties && local) {
      const {count, median} = totals(d.properties.GEOID);
      return {
        text:
          name(d) +
          ' · ' +
          count +
          ' reporting\nMedian ' +
          schoolNames[summaryMetric || height].toLowerCase() +
          ' · ' +
          unit(median, summaryMetric || height),
      };
    }
    if (d.properties)
      return {text: name(d) + ' · ' + cv(d.properties.v[metric])};
    return {
      text:
        d.short +
        ' · ' +
        unit(value(d, height), height) +
        '\n' +
        schoolNames[color] +
        '   ' +
        unit(value(d, color), color),
    };
  }
  const overlay = new MapboxOverlay({
    interleaved: false,
    getTooltip: ({object}) => tip(object),
    onClick: ({object}) => {
      if (object?.properties && local)
        return countySchools(object.properties.GEOID);
      if (object) {
        selection = object;
        detail();
        paint();
      }
    },
  });
  map.addControl(overlay);
  function homeView() {
    map.fitBounds(
      [
        [-125, 24],
        [-66, 50],
      ],
      {padding: mobile() ? 17 : 55, pitch: 0, bearing: 0, duration: 0},
    );
  }
  const bands = () =>
      color === 'use'
        ? ['Underutilized', 'Efficient', 'Overcrowded']
        : color === 'change'
          ? ['Below −25%', '−25 to <0%', '0% or more']
          : ['Below 25%', '25 to <50%', '50% or more'],
    colors = ['#ff8c5e', '#57dbc3', '#ad9bff'];
  function hue(d) {
    let v = value(d, color);
    if (v == null) return gray;
    let j =
      color === 'use'
        ? bands().indexOf(d.status[year])
        : color === 'change'
          ? +(v >= -25) + +(v >= 0)
          : +(v >= 25) + +(v >= 50);
    return colors[j] || gray;
  }
  const sorted = metrics.map((_, j) =>
    counties
      .map((f) => f.properties.v[j])
      .filter((v) => v != null)
      .sort((a, b) => a - b),
  );
  function paint() {
    if (!local) {
      let values = sorted[metric];
      cut = Array.from(
        {length: 6},
        (_, i) => values[Math.floor((values.length * (i + 1)) / 7)],
      );
      let layers = [
        new GeoJsonLayer({
          id: 'counties',
          data: counties,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 85],
          getLineColor: [12, 26, 33, 170],
          lineWidthMinPixels: 0.45,
          getFillColor: (d) => {
            let v = d.properties.v[metric];
            return hex(
              v == null ? '#303841' : mapColor[cut.filter((c) => v > c).length],
            );
          },
          updateTriggers: {getFillColor: metric},
        }),
        new GeoJsonLayer({
          id: 'states',
          data: states,
          filled: false,
          getLineColor: [193, 222, 224, 160],
          lineWidthMinPixels: 1,
        }),
      ];
      if (selection?.properties)
        layers.push(
          new GeoJsonLayer({
            id: 'selected',
            data: [selection],
            getFillColor: [12, 34, 52, 80],
            getLineColor: [255, 255, 255],
            lineWidthMinPixels: 3,
          }),
        );
      overlay.setProps({layers});
      return;
    }
    if (grouped()) {
      const summary = new Map(
        regions[state].counties.map((f) => [f.properties.GEOID, totals(f.properties.GEOID)]),
      );
      const sortedValues = Array.from(summary.values(), (v) => v.median)
        .filter((v) => v != null)
        .sort((a, b) => a - b);
      cut = Array.from(
        {length: 6},
        (_, j) => sortedValues[Math.floor((sortedValues.length * (j + 1)) / 7)],
      );
      overlay.setProps({
        layers: [
          new GeoJsonLayer({
            id: 'school-counties',
            data: regions[state].counties,
            pickable: true,
            autoHighlight: true,
            getLineColor: [13, 39, 42],
            lineWidthMinPixels: 1,
            getFillColor: (f) => {
              const v = summary.get(f.properties.GEOID).median;
              return hex(
                v == null ? gray : mapColor[cut.filter((c) => v > c).length],
              );
            },
            updateTriggers: {getFillColor: [year, height, summaryMetric]},
          }),
        ],
      });
      return;
    }
    const visible = regions[state].rows;
    const sparse = countyScope && byCounty.get(countyScope).length < 120;
    let scale =
        2 ** (11.7 - map.getZoom()) *
        Math.max(
          sparse ? 0.83 : 0.48,
          Math.min(1, 2 ** (map.getZoom() - 11.3)),
        ),
      // Small alternative programs may have only one enrolled student.
      // Limit visual height only. Medians and details use the full rate.
      ceiling = state === 'TX' && height === 'cost' ? 100000 : Infinity,
      z = (d) =>
        Math.min(value(d, height) || 0, ceiling) *
        scale *
        {cost: 0.015, en: 0.53, staff: 5}[height],
      focus = selection && !selection.properties ? [selection] : [];
    let list = visible.filter((d) => value(d, height) > 0),
      nodata = visible.filter((d) => !value(d, height));
    overlay.setProps({
      layers: [
        new ColumnLayer({
          id: 'schools',
          data: list,
          getPosition: pos,
          getElevation: z,
          getFillColor: (d) => hex(hue(d)),
          radius: 72 * scale,
          diskResolution: 16,
          pickable: true,
          autoHighlight: true,
          material: {ambient: 0.72, diffuse: 0.54, shininess: 16},
        }),
        new ScatterplotLayer({
          id: 'missing',
          data: nodata,
          getPosition: pos,
          getRadius: 3,
          radiusUnits: 'pixels',
          getFillColor: [143, 158, 168, 150],
          pickable: true,
        }),
        new ScatterplotLayer({
          id: 'ring',
          data: focus,
          getPosition: pos,
          getRadius: 14,
          radiusUnits: 'pixels',
          filled: false,
          stroked: true,
          getLineColor: [255, 255, 255],
          lineWidthUnits: 'pixels',
          getLineWidth: 2,
        }),
        new TextLayer({
          id: 'labels',
          data:
            map.getZoom() > 10.7
              ? [...visible.filter((d) => d.ros && d !== selection), ...focus]
              : focus,
          getPosition: (d) => [...pos(d), z(d)],
          getText: (d) => d.short,
          getSize: 11,
          getColor: [245, 251, 250],
          getPixelOffset: (d) =>
            mobile() && d.short === 'SPRING HILLS ES'
              ? [0, 36]
              : mobile() && d.short === 'ROSELLE MS'
                ? [-14, -18]
                : [0, -15],
          background: true,
          getBackgroundColor: [13, 25, 32, 230],
          backgroundPadding: [5, 3],
          pickable: true,
          parameters: {depthCompare: 'always'},
        }),
      ],
    });
  }
  function btn(label, fn, on = false, cls = '') {
    return (
      '<button class="' +
      cls +
      (on ? ' on' : '') +
      '" data-action="' +
      fn +
      '">' +
      label +
      '</button>'
    );
  }
  function actions(arr, fn, chosen) {
    return (
      '<div class=tabs>' +
      arr.map(([k, v]) => btn(v, fn + "('" + k + "')", chosen == k)).join('') +
      '</div>'
    );
  }
  function layout() {
    $('stage').classList.toggle('local', local);
    $('time').hidden = !local;
    $('rail').innerHTML = titles
      .map((t, j) =>
        btn(
          '<svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="' +
            icons[j] +
            '"/></svg>' +
            t,
          'route(' + j + ')',
          j === tab,
        ),
      )
      .join('');
    $('view').innerHTML =
      [
        ['USA', 'USA'],
        ...codes.map(k => [k, innerWidth < 1080 ? k : regions[k].name]),
      ]
        .map(([k, v]) => btn(v, "go('" + k + "')", local ? state === k : k === 'USA'))
        .join('') +
      (local ? btn(map.getPitch() > 5 ? '2D' : '3D', 'tilt()') : '');
    $('tools').innerHTML = local
      ? '<small>Education &nbsp; / &nbsp; ' + regions[state].name + '</small><h1>Public schools</h1><p>' +
        safe(countyScope ? geo(countyScope).properties.NAMELSAD : regions[city]?.name || city) +
        ' · ' +
        fmt(currentRows().length) +
        ' listings</p>' +
        (grouped() ? btn('3D schools', "go('" + state + "')", false, 'choice') :
          btn('County medians', 'overview()', false, 'choice')) +
        '<hr><small>Column height</small>' +
        (state === 'IL' ? ['cost', 'en', 'staff'] : ['cost', 'en'])
          .map((k) =>
            btn(schoolNames[k], "measure('" + k + "')", height === k, 'choice'),
          )
          .join('') +
        '<hr><small>Column color</small>' +
        actions(
          ['use', 'math', 'ela', 'science', 'change'].filter(k => k !== 'use' || state === 'IL').map((k) => [
            k,
            schoolNames[k],
          ]),
          'shade',
          color,
        ) +
        '<p style="margin-top:12px">' +
        (color === 'use'
          ? 'CPS ratings available for 2024–25 and 2025–26.'
          : color === 'change'
            ? 'Change since fall 2019.'
            : {IL:'Percent proficient. Standards changed in 2024–25.', NY:'Grades 3–8 proficiency. Science covers tested grades only.', CA:'CAASPP · standard met or exceeded.', FL:'Florida School Grades · achievement by subject.', TX:'STAAR · meets grade level or above. Spending excludes district-wide costs.'}[state]) +
        '</p><hr>' +
        btn('Browse schools →', 'browse()', false, 'choice') +
        (state === 'IL' ? btn('Compare spending', 'story()', false, 'choice') +
          btn('CPS leadership pay →', 'leadershipPay()', false, 'choice') :
          btn('District leadership pay →', 'leadershipPay()', false, 'choice'))
      : '<small>United States &nbsp; / &nbsp; Counties</small><h1>' +
        metrics[metric] +
        '</h1><p>' +
        meta[metric][1] +
        ' &nbsp;·&nbsp; ' +
        fmt(sorted[metric].length) +
        ' counties with data</p>' +
        metrics
          .map((m, j) => btn(m, 'choose(' + j + ')', j === metric, 'choice'))
          .join('') +
        '<hr><small>About this layer</small><p>' +
        safe(meta[metric][2]) +
        '</p><hr><small>Explore schools</small>' +
        codes.slice(1).map(k => btn(regions[k].name + ' schools →', "go('" + k + "')", false, 'choice')).join('') +
        btn('All Illinois schools →', "go('Illinois')", false, 'choice') +
        btn('Cook County →', "county(\'17031\')", false, 'choice') +
        btn('DuPage County →', "county(\'17043\')", false, 'choice');
    $('tools').innerHTML +=
      '<hr>' + btn('Data & coverage ↗', 'sources()', false, 'choice');
    paint();
    legend();
    detail();
  }
  function legend() {
    $('year').textContent = years[year];
    $('slider').value = year;
    if (grouped() && !cut.some((v) => v != null)) {
      $('legend').textContent =
        'No reported values for this year. Choose a different measure or year.';
      return;
    }
    if (grouped()) {
      $('legend').innerHTML =
        '<small>County median · ' +
        schoolNames[summaryMetric || height] +
        '</small><div class=ramp>' +
        mapColor.map((c) => '<i style="background:' + c + '"></i>').join('') +
        '</div><div class=row><span>≤ ' +
        unit(cut[0], summaryMetric || height) +
        '</span><span>&gt; ' +
        unit(cut[5], summaryMetric || height) +
        '</span></div>Choose a county for school columns';
      return;
    }
    $('legend').innerHTML = local
      ? '<small>Height · ' +
        schoolNames[height] +
        ' &nbsp; / &nbsp; Color · ' +
        schoolNames[color] +
        '</small>' +
        [...bands(), 'Unknown']
          .map(
            (t, j) =>
              '<i style="background:' + (colors[j] || gray) + '"></i>' + t,
          )
          .join('') +
        '<div class=muted style="font-size:11px">Dots · no positive height value' +
        (state === 'TX' && height === 'cost' ? '<br>Heights capped at $100k · select for full rate' : '') +
        '</div>'
      : '<small>' +
        metrics[metric] +
        ' · ' +
        meta[metric][1] +
        '</small><div class=ramp>' +
        mapColor
          .map(
            (c, j) =>
              '<i title="' +
              (j ? 'Above ' + cv(cut[j - 1]) : 'Up to ' + cv(cut[0])) +
              '" style="background:' +
              c +
              '"></i>',
          )
          .join('') +
        '</div><div class=row><span>≤ ' +
        short(cut[0]) +
        '</span><span>County quantiles</span><span>&gt; ' +
        short(cut[5]) +
        '</span></div>';
  }
  function line(k, v) {
    return '<div class=line><span>' + k + '</span><b>' + v + '</b></div>';
  }
  $('info').addEventListener('change', changeCpsYear);
  $('info').addEventListener('change', changeSchoolEthnicityYear);
  root.addEventListener('change', changeCpsPayYear);
  root.addEventListener('change', changeStatePay);
  root.addEventListener('input', (event) => {
    if (event.target.matches('.state-pay .pay-search')) void changeStatePay(event);
  });
  root.addEventListener('click', moreStatePay);
  function detail() {
    const d = selection;
    if (!d) {
      $('info').innerHTML = '';
      return;
    }
    let h = btn('×', 'dismiss()', false, 'close');
    if (d.properties) {
      let p = d.properties;
      h +=
        '<small>' +
        p.STATE_NAME +
        ' · ' +
        p.GEOID +
        '</small><h2>' +
        p.NAMELSAD +
        '</h2><div class=big>' +
        cv(p.v[metric]) +
        '</div><p>' +
        metrics[metric] +
        ' · ' +
        meta[metric][1] +
        '</p>' +
        metrics
          .map((t, j) =>
            j === metric ? '' : line(t + ' · ' + meta[j][1], cv(p.v[j], j)),
          )
          .join('');
      if (byCounty.has(p.GEOID))
        h += btn(
          'Explore ' + byCounty.get(p.GEOID).length + ' school listings →',
          "countySchools('" + p.GEOID + "')",
          false,
          'action',
        );
      if (!byCounty.has(p.GEOID))
        h += '<p>School records cover Illinois, New York, California, Florida and Texas.</p>';
    } else {
      let vs = years.map((_, j) => value(d, height, j)).slice(1, regions[state].last + 1),
        max = Math.max(1, ...vs);
      h +=
        '<small>' +
        safe(d.city) +
        ' · ' +
        safe(geo(d.county).properties.NAMELSAD) +
        ' &nbsp; / &nbsp; ' +
        years[year] +
        '</small><h2>' +
        safe(d.n) +
        '</h2><p>' +
        safe(d.addr) +
        ' · ' +
        d.zip +
        '<br>' +
        safe(d.gov) +
        ' · Grades ' +
        d.gr +
        '</p><div class=big>' +
        unit(value(d, height), height) +
        '</div><div class=muted>' +
        schoolNames[height] +
        '</div><div class=trend>' +
        vs
          .map(
            (v, j) =>
              '<button class="' +
              (year == j + 1 ? 'on' : '') +
              '" title="' +
              years[j + 1] +
              ' · ' +
              unit(v, height) +
              '" style="height:' +
              Math.max(2, (54 * v) / max) +
              'px" data-action="setYear(' +
              (j + 1) +
              ')"></button>',
          )
          .join('') +
        '</div><div class="row muted"><span>2018–19</span><span>' + years[regions[state].last] + '</span></div><hr>' +
        (state === 'IL' ? ['cost', 'en', 'staff', 'use'] : ['cost', 'en'])
          .map((k) => line(schoolNames[k], unit(value(d, k), k)))
          .join('') +
        '<br><small>State proficiency</small>' +
        ['ela', 'math', 'science']
          .map((k, j) =>
            line(
              schoolNames[k],
              d.tests[year][j] === 'Suppressed'
                ? 'Suppressed'
                : unit(value(d, k), k),
            ),
          )
          .join('') +
        cpsPanel(d.id, year) + schoolEthnicityPanel(d, year) + principalPayPanel(d) + statePrincipalPayPanel(d) +
        '<p style="margin-top:12px" class=muted>' +
        (d.flagged?.[year] ? 'Reported ' + unit(d.flagged[year], 'cost') +
          ' per pupil. Outside the California review range, excluded from map and medians. ' : '') +
        (state === 'NY' ? 'ELA and math cover grades 3–8. Science: ' +
          (year === 5 ? 'grade 8' : year >= 6 ? 'grades 5 and 8' : 'grades 4 and 8') + '. ' : '') +
        (state === 'TX' ? 'Campus operating expenses per fall student. District-wide costs excluded. Small programs can have unusually high rates. ' : '') +
        safe(d.note || '') +
        ' Dashes indicate missing records.</p>';
    }
    const info = $('info');
    const key = d.id ?? d.properties?.GEOID;
    if (info.dataset.selected !== String(key)) info.scrollTop = 0;
    info.dataset.selected = key;
    info.innerHTML = h;
    void hydrateSchoolEthnicity(info);
    void hydrateCpsPay(info);
    void hydrateStatePay(info);
  }
  function dismiss() {
    selection = null;
    paint();
    detail();
  }
  function setYear(j) {
    year = +j;
    paint();
    legend();
    detail();
  }
  function measure(k) {
    height = k;
    summaryMetric = null;
    panels();
    layout();
  }
  function shade(k) {
    color = k;
    summaryMetric = grouped() ? k : null;
    panels();
    layout();
  }
  function tilt() {
    if (grouped()) return go(state);
    map.easeTo({pitch: map.getPitch() > 5 ? 0 : 52});
    map.once('moveend', layout);
  }
  function street() {
    if (online) return;
    online = true;
    style.sources.localareas = {type: 'geojson', data: areas};
    style.layers.push({
      id: 'localareas',
      type: 'line',
      source: 'localareas',
      paint: {'line-color': '#8cabb7', 'line-opacity': 0.32},
    });
    map.setStyle(style, {diff: false});
  }
  function stop() {
    clearInterval(timer);
    timer = null;
    $('play').textContent = '▶';
  }
  function panels() {
    if (mobile()) $('tools').hidden = true;
  }
  function choose(j) {
    metric = j;
    route([1, 2, 4, 4, 5, 1][j], true);
  }
  function route(j, keep = false) {
    if (j === 6) {
      story();
      return;
    }
    if (j === 3) {
      if (!local) go(state);
      else if (mobile()) {
        $('tools').hidden = !$('tools').hidden;
        return;
      }
      if (!mobile()) $('tools').hidden = false;
      return;
    }
    if (mobile() && tab === j && !keep && j !== 0) {
      $('tools').hidden = !$('tools').hidden;
      return;
    }
    if (!keep) metric = [0, 0, 1, 0, 2, 4][j];
    tab = j;
    if (local || j === 0) {
      go('USA');
      tab = j;
    }
    layout();
    if (mobile()) panels();
    else $('tools').hidden = false;
  }
  function countySchools(id) {
    if (!byCounty.has(id)) return;
    go(regionFor(id), id);
  }
  function overview() {
    go(state, '', true);
  }
  function go(k, scope = '', summary = false) {
    if (k === 'Illinois') k = 'IL';
    if (k !== 'USA') activate(codes.includes(k) ? k : 'IL');
    countyScope = scope;
    countySummary = summary;
    summaryMetric = null;
    if (k !== 'USA' && k !== 'Chicago' && color === 'use') color = 'math';
    stop();
    panels();
    $('dialog').close();
    city = k;
    local = k !== 'USA';
    tab = local ? 3 : 0;
    selection = null;
    map.stop();
    if (!local) {
      homeView();
    } else {
      street();
      if (codes.includes(k)) {
        const rows = currentRows();
        map.fitBounds(
          rows
            .map(pos)
            .reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds()),
          {
            duration: 0,
            padding: {
              top: 80,
              bottom: mobile() ? 176 : 162,
              left: 52,
              right: 52,
            },
            pitch: 0,
            bearing: 0,
            maxZoom: 13,
          },
        );
        if (!summary) map.setPitch(scope ? 44 : 42);
      } else if (k === 'Chicago')
        map.jumpTo({
          center: [-87.688, 41.865],
          zoom: 11.55,
          pitch: 51,
          bearing: -14,
        });
      else
        map.fitBounds(
          (k === 'Roselle' ? schools.filter((s) => s.ros) : schools)
            .map(pos)
            .reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds()),
          {
            duration: 0,
            padding: {
              top: 95,
              bottom: mobile() ? 145 : 165,
              left: mobile() ? 62 : 85,
              right: mobile() ? 63 : 75,
            },
            pitch: k === 'Roselle' ? 34 : 28,
            bearing: 0,
            maxZoom: 13,
          },
        );
    }
    layout();
  }
  function county(id) {
    go('USA');
    panels();
    selection = geo(id);
    city = 'County';
    const coords = selection.geometry.coordinates.flat(Infinity),
      b = new maplibregl.LngLatBounds();
    for (let j = 0; j < coords.length; j += 2)
      b.extend([coords[j], coords[j + 1]]);
    map.fitBounds(b, {
      duration: 0,
      padding: {
        top: 65,
        left: 45,
        bottom: 95,
        right: mobile()
          ? 45
          : Math.min(330, map.getContainer().clientWidth * 0.44),
      },
      maxZoom: 8.8,
    });
    layout();
  }
  function school(id) {
    let d = find(id);
    go(regionFor(d.county), d.county);
    selection = d;
    map.jumpTo({
      center: pos(d),
      zoom: 13,
      pitch: 50,
      padding: {
        right: mobile()
          ? 0
          : Math.min(310, map.getContainer().clientWidth * 0.43),
        bottom: mobile() ? 180 : 0,
      },
    });
    map.setPadding({right: 0, bottom: 0});
    map.panBy([mobile() ? 0 : 145, mobile() ? 100 : 0], {duration: 0});
    layout();
  }
  function modal(h) {
    stop();
    $('copy').innerHTML = h;
    $('dialog').showModal();
    $('dialog').scrollTop = 0;
  }
  function leadershipPay(schoolId) {
    const selectedSchool = schoolId || (selection && !selection.properties ? selection.id : '');
    modal(state === 'IL' ? districtPayPanel() : stateDistrictPayPanel(state, selectedSchool));
    void hydrateCpsPay($('copy'));
    void hydrateStatePay($('copy'));
  }
  function schoolRow(d) {
    return btn(
      '<span>' +
        unit(value(d, height, Math.min(year, regions[regionFor(d.county)].last)), height) +
        '</span>' +
        safe(d.short) +
        ' · ' +
        safe(d.city) + ' · ' + regionFor(d.county),
      "school('" + d.id + "')",
      false,
      'schoolrow',
    );
  }
  function browse() {
    let rows = [...currentRows()];
    modal(
      '<small>' +
        years[year] +
        ' · ' +
        rows.length +
        ' records</small><h2>' +
        schoolNames[height] +
        '</h2>' +
        rows
          .sort((a, b) => (value(b, height) ?? -1) - (value(a, height) ?? -1))
          .map(schoolRow)
          .join(''),
    );
  }
  function story() {
    modal(
      '<small>Field notes &nbsp; / &nbsp; Chicago schools</small><h1>When enrollment falls faster than spending</h1><p>At Raby High School, fall enrollment fell from 346 students in 2018 to 78 in 2025. Estimated total spending rose 1.2%. Spending per pupil more than quadrupled.</p><p>Compare three schools below. The figures show spending per pupil in FY2019 and FY2026, including allocated central costs.</p>' +
        ['610334', '610245', '610157']
          .map((id) => {
            let d = find(id);
            return btn(
              '<span>' +
                unit(value(d, 'cost', 1), 'cost') +
                ' → ' +
                unit(value(d, 'cost', 8), 'cost') +
                '</span>' +
                d.short,
              "measure('cost');setYear(8);school('" + id + "')",
              false,
              'schoolrow',
            );
          })
          .join('') +
        '<p style="margin-top:15px">Estimated totals use state financial enrollment. District-wide spending per pupil rose 69.3% in nominal dollars. These comparisons alone cannot establish why costs changed.</p>' +
        btn('Review sources', 'sources()', false, 'action'),
    );
  }
  function sources() {
    modal(
      '<small>Atlellan / Sources</small><h1>Data & coverage</h1><p>County boundaries and metrics come from your country project. Seven bands divide available counties into roughly equal groups. Gray indicates unavailable data. Raw totals depend on population and reporting coverage.</p>' +
        meta
          .map(
            ([t, y, desc, url]) =>
              '<p><a target="_blank" rel="noopener" href="' +
              url +
              '">' +
              t +
              ' · ' +
              y +
              '</a><br>' +
              safe(desc) +
              '</p>',
          )
          .join('') +
        '<h2>New York, California, Florida and Texas</h2><p>2024–25 public school directory and locations from the <a href="https://educationdata.urban.org/documentation/schools.html" target="_blank" rel="noopener">NCES Common Core of Data via Urban Institute</a>. History follows those schools by federal and state ID from 2018–19 through 2024–25. Closed schools are excluded. Some programs share locations. Enrollment is fall membership. No statewide spring tests in 2020. Testing participation varied in 2021. Spending and performance definitions differ by state. Compare within a state.</p><p><a href="https://data.nysed.gov/downloads.php">New York State Report Cards</a> · Federal, state and local spending per pupil. Grades 3–8 ELA and math, science in grades 4 and 8 through 2021–22, grade 8 in 2022–23 and grades 5 and 8 afterward. For 2018–19 only single-grade science records are shown when combined results are absent. High school Regents results excluded.</p><p>California · <a href="https://www.cde.ca.gov/fg/ac/es/essappedata.asp">ESSA school and central spending per pupil</a> and <a href="https://caaspp-elpac.ets.org/caaspp/">CAASPP</a> Smarter Balanced and CAST, all grades meeting or exceeding the standard. California spending below $500 or above $200,000 per pupil is flagged in details and omitted from columns and medians pending review for potential unit errors. These are atlas screening thresholds.</p><p>Florida · <a href="https://cdn.fldoe.org/finance/fl-edu-finance-program-fefp/essa.stml">ESSA total spending per pupil</a> and <a href="https://cdn.fldoe.org/accountability/accountability-reporting/school-grades/archives.stml">School Grades achievement components</a>. Standards and assessments changed over time.</p><p>Texas · <a href="https://tea.texas.gov/about-tea/state-funding/state-funding-reports-and-data/peims-multiple-file-financial-data-downloads">PEIMS actual expenditures</a> assigned to the campus (operating objects 61–64, functions 11–61) divided by fall enrollment. This atlas calculation excludes central costs, debt and capital outlay. Texas column heights stop at $100,000 per pupil. Details and medians use the full rate. <a href="https://rptsvr1.tea.texas.gov/perfreport/tapr/2025/index.html">TAPR</a> shows the percent of all students meeting or exceeding grade level on STAAR by subject.</p><h2>Illinois school records</h2><p>2025–26 statewide snapshot. 4,536 listings across 102 counties. County medians show the last measure selected. Click a county for individual school columns. 3,828 Illinois Report Card schools and additional public directory listings, including specialized programs. Sites can move or close. The map uses NCES EDGE locations, CPS points and address matches. County shading shows unweighted school medians for the selected year, excluding missing data. <a href="https://nces.ed.gov/programs/edge/Geographic/SchoolLocations" target="_blank">NCES</a> · <a href="https://www.isbe.net/pages/data-analysis-directories.aspx" target="_blank">ISBE directories</a>. Shared sites may overlap. Lake Park combines both campuses. Enrollment comes from Illinois report cards except for schools matched to the CPS fall roster. Column height is linear within each view and scales with zoom. Rates are nominal.</p><p>Staffing is limited to 22 matched CPS schools. Utilization uses CPS adjusted ratings in the last two years only. Gray columns lack a color measure. The state changed proficiency standards in 2024–25. Avoid comparing across that break. No 2019–20 proficiency results.</p><p><a href="https://www.isbe.net/Pages/Illinois-State-Report-Card-Data.aspx" target="_blank">Illinois Report Card</a> · <a href="https://www.cps.edu/about/district-data/demographics/" target="_blank">CPS enrollment</a> · <a href="https://www.cps.edu/services-and-supports/school-facilities/facility-standards/" target="_blank">Facilities</a> · <a href="https://www.cps.edu/about/finance/employee-position-files/" target="_blank">Staffing</a></p><p>Heights adjust to zoom. Zooming out keeps schools visible. Select County medians for the statewide summary or USA for the national map. Drag with the right mouse button to tilt. CPS School Locator, schools.ateya.org ID crosswalk, City of Chicago, Esri, OpenFreeMap, OpenMapTiles and OpenStreetMap contributors.</p>',
    );
  }
  $('search').oninput = () => {
    let q = $('search').value.trim().toLowerCase(),
      out = '';
    if (q) {
      for (const k of codes)
        if (regions[k].name.toLowerCase().startsWith(q) || k.toLowerCase() === q)
          out += btn(regions[k].name + ' · Schools', "go('" + k + "')");
      let match = counties
        .filter((f) =>
          [name(f), f.properties.GEOID, f.properties.STATE_NAME]
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
        .sort(
          (a, b) =>
            Number(b.properties.STUSPS === state) -
            Number(a.properties.STUSPS === state),
        );
      out += match
        .slice(0, 6)
        .map((f) => btn(name(f), "county('" + f.properties.GEOID + "')"))
        .join('');
      out += schools
        .filter((d) =>
          [
            d.short,
            d.n,
            d.city,
            d.area,
            d.id,
            d.rcdts,
            d.nces,
            d.zip,
            d.addr,
            d.gov,
          ]
            .join(' ')
            .toLowerCase()
            .includes(q),
        )
        .sort(
          (a, b) =>
            Number(b.short.toLowerCase().includes(q)) -
            Number(a.short.toLowerCase().includes(q)),
        )
        .slice(0, 15)
        .map(schoolRow)
        .join('');
    }
    $('results').innerHTML =
      out || (q ? '<p style="padding:12px">No matches</p>' : '');
  };
  $('search').onkeydown = (e) => {
    if (e.key === 'Enter') $('results').querySelector('button')?.click();
    if (e.key === 'Escape') $('results').innerHTML = '';
  };
  document.addEventListener('click', (e) => {
    if (e.target !== $('search')) {
      $('results').innerHTML = '';
      $('search').value = '';
    }
  });
  $('slider').oninput = (e) => {
    stop();
    setYear(e.target.value);
  };
  $('play').onclick = () => {
    if (timer) return stop();
    $('play').textContent = 'Ⅱ';
    timer = setInterval(() => setYear((year % regions[state].last) + 1), 1800);
  };
  $('source').onclick = sources;
  $('bar').onclick = () => {
    $('tools').hidden = !$('tools').hidden;
  };
  $('plus').onclick = () => map.zoomIn({}, {manual: true});
  $('minus').onclick = () => map.zoomOut({}, {manual: true});
  $('north').onclick = () => map.resetNorth();
  $('reset').onclick = () => {
    metric = 0;
    height = 'cost';
    color = 'use';
    year = 8;
    go('Illinois');
  };
  map.on('zoom', () => {
    if (local) {
      if (countySummary && map.getZoom() >= 8.2) countySummary = false;
      if (!grouped()) summaryMetric = null;
      paint();
      legend();
    }
  });
  function inside(geometry, x, y) {
    const polygons =
      geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.coordinates;
    return polygons.some(([ring]) => {
      let contained = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = ring[i],
          [c, d] = ring[j];
        if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a)
          contained = !contained;
      }
      return contained;
    });
  }
  map.on('zoomend', (e) => {
    if (!e.originalEvent && !e.manual) return;
    let {lng, lat} = map.getCenter();
    if (local || map.getZoom() <= 9) return;
    const hit = supported.find(f => inside(f.geometry, lng, lat));
    if (hit) {
      local = true;
      activate(hit.properties.STUSPS);
      city = state;
      countyScope = '';
      color = 'math';
      selection = null;
      tab = 3;
      street();
      layout();
    }
  });

  const commands = {
    route,
    choose,
    measure,
    shade,
    tilt,
    go,
    county,
    overview,
    countySchools,
    school,
    browse,
    story,
    sources,
    leadershipPay,
    setYear,
    dismiss,
  };
  $('closeDialog').onclick = () => $('dialog').close();
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    for (const part of button.dataset.action.split(';')) {
      const match = /^([a-zA-Z]+)\((?:'([a-zA-Z0-9]+)'|(\d+))?\)$/.exec(part);
      if (!match || !Object.hasOwn(commands, match[1])) continue;
      commands[match[1]](
        match[2] ?? (match[3] === undefined ? undefined : Number(match[3])),
      );
    }
  });
  panels();
  const q = new URLSearchParams(location.search);
  const requested = (q.get('state') || q.get('city') || '').toLowerCase();
  const initial = codes.find(k => [k.toLowerCase(), regions[k].name.toLowerCase()].includes(requested)) || 'IL';
  if (find(q.get('school'))) school(q.get('school'));
  else if (geo(q.get('county'))) county(q.get('county'));
  else if (byCounty.has(q.get('schools'))) countySchools(q.get('schools'));
  else if (q.get('view') === 'counties') go(initial, '', true);
  else if (q.get('view') === 'usa') go('USA');
  else if (q.get('city') === 'roselle') go('Roselle');
  else if (q.get('city') === 'chicago') go('Chicago');
  else go(initial);
}
