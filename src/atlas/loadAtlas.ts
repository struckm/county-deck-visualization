import {loadMapGeometry} from '../data/loadCounties';

const metrics = [
  ['population-2024', ''],
  ['ppp', 'approved'],
  ['medicaid-2024', 'paid'],
  ['medicaid-enrollment-2024', 'enrolled'],
  ['crime-2025', 'offenses'],
  ['h1b-fy2025', 'certifiedWorkerPlacements'],
] as const;

async function read(name: string) {
  const response = await fetch('/data/' + name + '.json');
  if (!response.ok) throw new Error(name + ' returned HTTP ' + response.status);
  return response.json();
}

export async function loadAtlas() {
  const [geometry, series, schools, areas, style] = await Promise.all([
    loadMapGeometry(),
    Promise.all(metrics.map(([id]) => read('county-' + id))),
    Promise.all(['atlas-schools', 'atlas-ny', 'atlas-ca', 'atlas-fl', 'atlas-tx'].map(read)),
    read('chicago-areas'),
    read('street-style'),
  ]);
  const counties = geometry.counties.features.map((feature) => {
    const id = feature.properties.GEOID;
    const v = series.map((db, i) => {
      const field = metrics[i][1];
      return (field ? db.counties[id]?.[field] : db.values[id]) ?? null;
    });
    return {...feature, properties: {...feature.properties, v}};
  });
  const meta = series.map((db) => [
    db.label,
    db.vintage,
    db.description,
    db.source.url,
  ]);
  return {
    counties,
    states: geometry.states.features,
    schools: schools.flatMap((rows, index) => index === 0 ? rows :
      rows.map((d: {id: string; n: string}) => ({
        ...d, short: d.n, nces: d.id.slice(1),
      }))),
    areas,
    style,
    meta,
  };
}
