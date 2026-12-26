# U.S. county Deck.gl foundation

A small, reusable TypeScript + Deck.gl county choropleth using the 2023 Census
1:5,000,000 cartographic boundary file. The metric selector currently includes
county population, PPP approved amount, FBI-reported offenses, Medicaid
coverage estimates, and Medicaid provider spending, plus categorical
race/ethnicity views.
The application uses direct DOM updates and persistent `Deck` instances; it has
no UI framework or component runtime.

The numeric quantile and logarithmic color-scale calculations run in a small
WebAssembly module written in AssemblyScript. Browser and Deck.gl integration
remain in TypeScript, where the required DOM and WebGL APIs are native. The
Wasm binary is rebuilt automatically before development, tests, and production
builds; it can also be generated directly with `npm run build:wasm`.

Every metric and categorical overlay has a shareable deep link using the
`metric` query parameter. For example, selecting the H-1B layer updates the URL
to `?metric=<metric-id>`. Loading that URL restores the selection, and browser
Back and Forward move through previous dropdown choices.

## Google Analytics

The production page installs Google's standard `gtag.js` snippet for GA4 web
stream `G-7S4TK8S2RS`. Dropdown changes and browser Back/Forward navigation are
recorded as virtual page views because they update the URL without a full page
reload.

Click a county to open a focused detail overlay. The overlay fits the selected
geometry into its own independently interactive Deck.gl view and exposes the
county metric, water area, GEOID, and state. Close it with the × button, the
Escape key, or a click outside the panel.

## Run locally

```bash
npm install
npm run dev
```

The AssemblyScript source is in `assembly/colorScale.ts`. Vite loads the
compiled `src/wasm/colorScale.wasm` once at startup, after which metric changes
reuse the initialized instance.

## County metric contract

`CountyChoropleth` receives geometry and metric data separately. Create a
`CountyMetric` whose `values` map is keyed by the Census five-digit county
`GEOID`, then pass it to the map:

```ts
const metric = {
  id: 'example',
  label: 'Example metric',
  values: new Map([
    ['17031', 42],
    ['06037', 81],
  ]),
  formatValue: (value: number) => value.toFixed(1),
};

const map = new CountyChoropleth(
  container,
  counties,
  metric,
  (county) => showCountyDetail(county),
);
```

Call `setMetric(metric)` to update the persistent national and detail Deck
instances without remounting the map. The long-lived choropleth object owns
rendering, hover, selection highlighting, and the legend; the application owns
loading, metric construction, the selector, and selected-county state.
`CountyDetailOverlay` is a separate detail surface, so county-specific layers
such as Census tracts or local facilities can be added without coupling them to
the national layer. Its Deck.gl renderer is measured and warmed while hidden,
then reused across selections so the blurred detail surface opens promptly.

## Data

`public/data/us-counties-2023.geojson` is derived from the included Census
shapefile and retains only the fields used by the visualization. The source
uses NAD83; the browser-ready file is explicitly written as EPSG:4326.

`public/data/us-states-2023.geojson` is the matching Census 1:5,000,000 state
cartographic boundary file. It is rendered as a separate, thicker outline above
the county polygons so state borders remain visually distinct from county
borders at every zoom level.

The browser loads both geometry collections from the generated
`public/data/us-counties-states-2023.topojson`. It shares common boundary arcs
and quantizes coordinates to a one-million-step grid, substantially reducing
the initial transfer while retaining suitable precision at the map's maximum
zoom. Rebuild it after changing either source GeoJSON file with:

```bash
npm run build:data:geometry
```

`public/data/county-population-2024.json` contains 3,144 county and
county-equivalent estimates from the Census Population Estimates Program. All
3,144 records join to the boundary file. The source does not provide matching
records for American Samoa, Guam, the Northern Mariana Islands, Puerto Rico, or
the U.S. Virgin Islands, so those areas intentionally display as no data.

`public/data/county-demographics-2024.json` adds matching July 1, 2024 sex,
race, and Hispanic-origin estimates to the county detail overlay. The artifact
retains age-65+ fields for analysis, but the population popup does not display
them. Its race/ethnicity bars are mutually exclusive: Hispanic/Latino of any race plus
six non-Hispanic race groups. This ensures the categories sum to the displayed
county population rather than double-counting people.

The main Metric selector includes a categorical “Largest race & ethnicity
group” view. It colors every covered county by its largest mutually exclusive
group, even when that group is below 50% of residents. Groups that do not lead
in any county are omitted from the legend.

`public/data/county-crime-2025.json` aggregates 2025 FBI National
Incident-Based Reporting System (NIBRS) Group A offenses to Census county
GEOIDs. It covers 2,982 counties and county equivalents. Selecting “Reported
offenses” colors counties by offense count and changes the county detail card
to show reported incidents plus known-offender sex, ethnicity, and race.
Unknown and not-specified demographic values remain visible.

NIBRS is a voluntary law-enforcement reporting system, so these values are not
counts of every crime committed. Reports are attributed to the county
containing the FBI-published agency location; multi-county agencies therefore
have approximate county attribution. Counties without attributed 2025 reports
display as no data, not zero.

The “Largest known-offender race” metric colors each covered county by the
largest reported known-offender race category, even when that category is
below 50%. Unknown and not-specified race records remain visible in the county
profile but do not determine the map color.

`public/data/county-ppp.json` aggregates all 2020–2021 loans in the local
`ppp-data` PostgreSQL database to Census county GEOIDs. Selecting “PPP approved
amount” colors counties by current approval amount and changes the county
detail card to show loan count, approved and forgiveness amounts, jobs
reported, and borrower-reported owner gender, ethnicity, and race. Approved
amount and forgiveness are deliberately shown as separate measures, and
unanswered demographic fields remain visible.

County names provide the primary join. The builder uses official Census
ZIP-to-county relationship files for ambiguous independent cities and to map
Connecticut's former counties into the planning regions used by the 2023
boundary file. Of 11,468,210 database rows, 11,467,137 are represented in the
artifact; 630 lack a county and 443 have county/ZIP values that cannot be
matched.

`public/data/county-medicaid-2024.json` aggregates the HHS Medicaid Provider
Spending by HCPCS data in the local `medicaid_fraud` database. Selecting
“Medicaid paid amount” colors counties by 2024 Medicaid and CHIP payments and
changes the detail card to show attributed providers, claim lines, paid amount
per line, published aggregate cells, and negative adjustment cells.

This layer is provider spending, not evidence or a finding of fraud. Spending
is attributed to the servicing provider's current NPPES practice ZIP, with the
billing provider as fallback; it does not represent patient residence or
necessarily the service location. The source suppresses provider/procedure/month
cells with fewer than 12 patients or fewer than 12 claim lines. The artifact
maps $190.3 billion to 3,143 counties. Another $1.94 billion is associated with
1,062 postal ZIPs that have no Census ZCTA-to-county relationship, most often
institutional or unique-use ZIP codes.

`public/data/county-medicaid-enrollment-2024.json` and its CSV companion contain
county estimates from Census ACS table C27007. The map offers both estimated
enrollment and the estimated share of the civilian noninstitutionalized
population with Medicaid or other means-tested public coverage. These are 2024
ACS 5-year estimates pooled across 2020–2024, not administrative enrollment or
a point-in-time caseload. The artifact covers 3,222 county equivalents in all
50 states, the District of Columbia, and Puerto Rico and retains 90% margins of
error plus under-19, age 19–64, and age 65+ estimates.

The “Medicaid paid per estimated enrollee” layer divides the 2024 HHS provider
payments attributed to provider practice locations by the ACS county resident
coverage estimate. Selecting a county shows the total paid amount, estimated
covered residents, and calculated ratio together. Because provider location can
differ from patient residence and the ACS denominator is a pooled survey
estimate that includes other means-tested public coverage, this is an
analytical comparison rather than an official CMS per-member cost.

`public/data/county-h1b-fy2025.json` combines the four quarterly FY2025 DOL
Labor Condition Application disclosure files with the full-year worksite file.
It filters to H-1B cases and maps certified worksite placements to 2,545 county
equivalents using reported county names and Census ZIP relationships. County
profiles include certified applications and placements, annualized offered and
prevailing wages, secondary-entity placements, and the leading employers and
occupations. A certified LCA is a wage attestation—not a USCIS petition
approval, confirmed hire, or count of unique people. The large source
workbooks remain local and are excluded from Git; the compact artifact,
converter, source notes, and validation report are versioned.

The compact population artifact is reproducible from the official Census CSV:

```bash
node scripts/build-population-metric.mjs \
  co-est2024-alldata.csv \
  public/data/county-population-2024.json
```

The demographic artifact is generated from `CC-EST2024-ALLDATA`:

```bash
node scripts/build-county-demographics.mjs \
  cc-est2024-alldata.csv \
  public/data/county-demographics-2024.json
```

The crime builder consumes the FBI's state-level 2025 NIBRS ZIP packages. The
first argument is a temporary JSON object mapping full state names to the
signed package URLs returned by the FBI Crime Data Explorer downloads page.
ZIP files are cached locally so reruns do not download them again:

```bash
node scripts/build-county-crime.mjs \
  nibrs-2025-links.json \
  public/data/us-counties-2023.geojson \
  public/data/county-crime-2025.json \
  /tmp/nibrs-2025-cache
```

The PPP artifact is generated from the local `ppp-data` database. The builder
downloads the official Census ZIP relationship files needed for fallback
county attribution:

```bash
node scripts/build-county-ppp.mjs \
  public/data/us-counties-2023.geojson \
  public/data/county-ppp.json \
  ppp-data
```

The Medicaid artifact is generated with a temporary read-only aggregation of
the local database and the official Census ZIP relationship files:

```bash
node scripts/build-county-medicaid.mjs \
  public/data/us-counties-2023.geojson \
  public/data/county-medicaid-2024.json \
  medicaid_fraud \
  2024
```

Future election and HHS inputs should be normalized to the same metric
file shape: metadata plus one numeric value per five-digit county GEOID. Raw
records must be aggregated to county level before entering the browser bundle;
the map should not contain source-specific joins or aggregation logic.
# Daily analytics Workers

The GA4 email report is implemented as three private Cloudflare Workers:

1. `county-analytics-collector` runs daily at `06:00 America/Chicago`, queries
   the previous local calendar day from GA4, and calls the report generator.
2. `county-analytics-report-generator` formats the analytics sections as HTML
   and plain text, then calls the email sender.
3. `county-analytics-email-sender` sends the report from
   `analytics@reports.markstruck.com` to `markstruck@comcast.net` through
   Resend's API.

The two downstream Workers have no public URL. They are reachable only through
Cloudflare service bindings. The collector exposes a token-protected on-demand
endpoint at `POST /generate`. Deploy them in dependency order with:

```sh
npm run deploy:analytics
```

Before deployment:

- Enable the Google Analytics Data API in a Google Cloud project.
- Create a service account, give its email Viewer access to GA4 property
  `327638989`, and add `GA_CLIENT_EMAIL` and `GA_PRIVATE_KEY` as secrets on the
  collector Worker.
- Add a strong random `ON_DEMAND_TOKEN` secret to the collector Worker. Generate
  and email yesterday's report with:

  ```sh
  curl -X POST https://county-analytics-collector.<account-subdomain>.workers.dev/generate \
    -H "Authorization: Bearer $ON_DEMAND_TOKEN"
  ```

  To generate a particular date, add a JSON body:

  ```sh
  curl -X POST https://county-analytics-collector.<account-subdomain>.workers.dev/generate \
    -H "Authorization: Bearer $ON_DEMAND_TOKEN" \
    -H "Content-Type: application/json" \
    --data '{"reportDate":"2026-08-26"}'
  ```
- Register the GA4 event-scoped custom dimensions used in the report:
  `county_name`, `state_code`, `county_geoid`, `metric_id`, `metric_label`, and
  `contact_method`.
- Verify `reports.markstruck.com` as a sending domain in Resend and add its API
  key as the `RESEND_API_KEY` secret on the email sender Worker.

## Atlellan local atlas

Run `npm run dev -- --host 127.0.0.1` and open the URL Vite prints.
The root opens the new atlas. Use `/?city=chicago`, `/?city=roselle`,
`/?county=17031`, or `/?school=610334` for a starting location.
The original application remains available at `/?view=classic` and on
existing `?metric=` links. The analytics tag is disabled on localhost.

The atlas reuses the project's county TopoJSON and six metric files.
The homepage opens Illinois in 3D. Open `/?view=counties` for statewide medians,
`/?view=usa` for the national atlas, `/?schools=17019`
for Champaign County schools or `/?school=010010010260001` for a profile.

The 2025–26 snapshot in public/data/atlas-schools.json contains 4,536
listings across 102 counties. This includes 3,828 Illinois Report Card
schools plus directory-only entities such as special programs, alternative
sites and co-locations. Listings do not represent unique buildings. The
2026–27 CPS roster remains available, so schools may reflect different years.
Locations use NCES EDGE 2025–26, CPS School Locator, Esri and Census
address matches. School records are linked by RCDTS and NCES identifiers
using the ISBE directory and the earlier CPS crosswalk. County is assigned
by NCES where possible, otherwise by directory or CPS location.

Array indexes 1 through 8 mean 2018–19 through 2025–26. Financial and test
results are from ISBE. Chicago roster enrollment is the CPS fall count.
Elsewhere enrollment uses the state report cards. Staffing and utilization
are partial CPS series. Missing and suppressed results are not zero.
County medians exclude missing values and weight schools equally.
Proficiency standards changed in 2024–25. No 2019–20 state proficiency
rates are available. Street tiles require internet access to OpenFreeMap.

### Additional school maps

Use `/?state=NY`, `/?state=CA` `/?state=FL` or `/?state=TX`. Add `&view=counties` for
county medians. Illinois remains the landing view. The new maps follow
2024–25 public school listings back to 2018–19 using the annual
[NCES CCD via Urban](https://educationdata.urban.org/documentation/schools.html)
directory (enrollment, address, coordinates and IDs). Closed schools are
excluded. Totals are for the mapped cohort, not historical state totals.

* [New York report cards](https://data.nysed.gov/downloads.php) use BEDS
  codes, combined federal, state and local spending per pupil and grades
  3–8 proficiency. Science follows the available tested grades.
* [California ESSA](https://www.cde.ca.gov/fg/ac/es/essappedata.asp) sums
  school and central federal and state/local components. Match CDS codes,
  then unique seven-digit school codes for differing district identifiers.
  Values below $500 or above $200,000 are kept in flagged for review and
  excluded from medians and bars. [CAASPP](https://caaspp-elpac.ets.org/caaspp/)
  uses all-grade Smarter Balanced and CAST results.
* Florida uses district and school codes to join [total ESSA per-pupil costs](https://cdn.fldoe.org/finance/fl-edu-finance-program-fefp/essa.stml)
  and [School Grades achievement percentages](https://cdn.fldoe.org/accountability/accountability-reporting/school-grades/archives.stml).

* Texas uses annual nine-digit campus IDs to match [PEIMS actuals](https://tea.texas.gov/about-tea/state-funding/state-funding-reports-and-data/peims-multiple-file-financial-data-downloads)
  and [TAPR STAAR rates](https://rptsvr1.tea.texas.gov/perfreport/tapr/2025/index.html).
  Direct operating costs sum regular and nonprofit charter campus records
  (units 001–698, functions 11–61, object prefixes 61–64) per fall student.
  No central costs are allocated. The $100,000 cap affects map height only.
  Scores show all grades meeting or exceeding grade level by subject.

Year index 1 is 2018–19 and 7 is 2024–25. Test order is ELA, math,
science. Blanks and suppressed scores never count as zero. Definitions
vary by state and year. Staffing and utilization remain CPS-only.

### Visitor dashboard

The collector serves `/dashboard` and a read-only `GET /realtime` endpoint.
Run `npx wrangler dev -c wrangler.analytics-collector.jsonc --local --port 8787`
and open http://127.0.0.1:8787/dashboard. Preview sample data works offline.
Live mode uses the existing GA4 collector credentials and a separate, high-entropy
`DASHBOARD_TOKEN` Worker secret. Set it with
`npx wrangler secret put DASHBOARD_TOKEN -c wrangler.analytics-collector.jsonc`
and deploy the collector with `npm run deploy:analytics:collector`.
Use the collector's HTTPS /dashboard URL, never put the key in a URL.
The dashboard keeps the key in tab memory and refreshes while visible.
The 30-minute user total is a separate GA4 query, not a sum of city counts.

### Historical analytics

After signing in at `/dashboard`, use Today or Yesterday for hourly views
and visitors, or choose 7, 30, 90 days or Custom for daily totals. Rolling
windows include today. Single-day custom ranges also use hours. The comparator
is the previous equal number of full calendar days. Today is incomplete.
Calendar presets use America/Chicago. GA4 returns dates and hours in the
property time zone, which should also be America/Chicago.

The authenticated GET /history endpoint takes inclusive start and end dates
(YYYY-MM-DD, at most 366 days) and uses the existing dashboard key and GA4
read-only credentials. Historical data refreshes every 15 minutes when visible.
Live still refreshes every minute. The sample mode makes no GA4 requests.
Country outlines in world.json are simplified from Natural Earth 1:110m
Admin 0 Countries (public domain). Small territories may only appear in the list.
No mapping service receives analytics data. Device and location counts are
distinct per group and should not be summed. Average engagement is total
foreground seconds divided by active users.

### School race and ethnicity enrollment

New York, California, Florida and Texas school details include independently
selectable NCES CCD fall enrollment years, 2018–19 through 2025–26, linked by
12-digit NCES school ID. Counts use all grades and all sexes from the
[Urban Institute Education Data Portal](https://educationdata.urban.org/documentation/schools.html).
Shares use the published total enrollment, rather than a sum of available
categories. Missing/not applicable counts remain missing, suppressed values
are labeled, and zero counts remain zero. A school without a record for the
selected year displays an explicit missing-report message. The selected year
applies only to the ethnicity table. Existing CPS data and its independent year
selector are retained.

Rebuild the public state files with `python3 scripts/build-school-ethnicity.py`.
The importer caches API pages in the system temporary directory so interrupted
imports can resume. State files load on demand when school details open.

### CPS principal and district leadership pay

CPS school details show named principal, acting principal and interim principal
records, with annual salary, annual benefit cost and their sum. The Illinois
schools toolbar includes **CPS leadership pay**, which shows district executives
and network chiefs separately. Both views offer independent roster-year selectors
for 2017–2026, defaulting to the latest year. These are calendar-year snapshots,
not academic-year earnings. Each view identifies the exact snapshot date and links
to its original CPS roster. One latest published snapshot per calendar year is used
(December 31 for 2017–2025; September 30 for 2026).

Source files and dates are recorded in `data/cps-leadership-pay/sources.json`.
The official CPS school profile datasets (SY2018–19 and SY2024–25) link payroll
finance-unit IDs to school IDs. Ambiguous/reused units are excluded from school
attribution; unmatched principal records remain available in the leadership view.
No school-name matching is used. Multiple named people listed for the same
position are preserved and flagged, rather than silently deduplicated or summed.
Vacant positions are excluded, including historical budgeted compensation estimates.
Assistant and resident principals are outside this view's scope. District leadership
includes chief/deputy chief and superintendent titles plus General Counsel;
Chief Investigator and Chief Performance Analyst are excluded. Chief of Schools
and Deputy Chief of Schools appear in the separate network group.

`Annual Salary` and `Annual Benefit Cost` are preserved from the public roster,
including missing values. `FTE Annual Salary` is retained in the data for traceability;
it is not substituted for the position's annual salary. Salary plus benefits is
calculated only when both amounts are present. Roster figures are annual rates/costs
at the snapshot, not actual annual earnings. Charter-operator employees may not be
included in CPS's payroll. Pay data load only when a salary view opens.

To rebuild, install `scripts/requirements-cps-pay.txt` in a Python environment and run
`python3 scripts/build-cps-leadership-pay.py`. Raw XLS files are cached in the system
temporary directory. The importer records SHA-256 source hashes, source row numbers,
excluded vacancies, unmatched records and reconciliation counts in
`data/cps-leadership-pay/validation.json`.

### Leadership pay in New York, California, Florida and Texas

School details include a separate principal pay section. The school toolbar's
**District leadership pay** view has district, reporting-year and role selectors,
name/position search, and incremental record loading. Available years follow the
selected district and default to its newest imported records. All records are individual
employee rows or single-position disclosures. Averages and salary schedules are
excluded. Missing benefits remain missing, and combined pay is calculated only
when both pay and benefits are published. School assignment gaps are explicit;
district records are never presented as the selected school's principal without
an exact full school-name match inside an officially matched district.

Coverage and reporting bases differ:

- New York: NYSED single-position budget disclosures for 2018–19 through 2026–27.
  Names are not published; principal and other administrator coverage is subject
  to annual reporting thresholds. Big Five city districts and BOCES are excluded
  from that source. NYC Open Data supplies named annual base-rate records for
  fiscal years ending 2018–2025, grouped citywide because school assignments and
  benefits are not in the payroll file. The reporting period is shown per record;
  a numeric year selector does not imply the two sources use the same period.
- California: State Controller GCC individual K–12 employee-position rows for
  calendar years 2024 and 2025. Names are not published. Reported wages include
  other pay and may reflect part-year work. Benefit contributions are retirement
  plus health and can include pension unfunded-liability costs. Participation is
  voluntary; coverage is incomplete. Anonymous rows are preserved separately,
  never averaged, summed across people, or treated as named appointments.
- Texas: named TEA superintendent fall-snapshot records for 2018–19 through
  2025–26. Scheduled base pay can be budgeted if the scheduled amount is unknown.
  A reported zero means not submitted and is treated as missing, following TEA's
  definition. FTE pay and supplemental pay are separate fields, never benefits.
  Individual principal pay and benefit amounts are gaps; TEA staff averages are
  deliberately excluded.
- Florida: an explicit coverage gap. No individual payroll records are imported
  in this release; the reviewed statewide FDOE staff files contain averages.
  The year selector is disabled with **No individual records**, rather than
  presenting averages, placeholders or estimates as individual compensation.

NCES CCD 2024 district directory IDs join schools to state district IDs. California
employers match unique official district names within a county; ambiguous employers
remain browsable without a school association. Other districts use exact state
IDs. Current district crosswalks do not reconstruct historical school transfers.
Missing employer, school, role or year records do not imply zero compensation.

Sources and download URLs are in `data/state-leadership-pay/sources.json`; hashes
and imported coverage counts are in `validation.json` in the same directory.
Install `scripts/requirements-state-pay.txt`, run
`python3 scripts/fetch-state-leadership-pay.py --raw-dir <cache>`, download the two
California GCC archives through the public Downloads page, then run
`python3 scripts/build-state-leadership-pay.py --raw-dir <cache> --california-dir <zip-directory>`.
Raw payroll and directory files remain in the cache; only requested leadership
records are included in the published state JSON files, loaded on demand.
