'use strict';
// Rebuild only from public, checked-in metadata. Never import a seed runner or a database.
const path = require('node:path');
const fs = require('node:fs');
const { validateRssUrl } = require('./rss.cjs');
const root = path.resolve(__dirname, '../..');
require(path.join(root, 'backend/node_modules/ts-node')).register({
  transpileOnly: true, skipProject: true, compilerOptions: { module: 'CommonJS', moduleResolution: 'node' },
});
const { manualOutletSeedCatalog } = require(path.join(root, 'media-bias-atlas/backend/scripts/data/manualOutletSeedCatalog.ts'));
const { DEFAULT_SOURCES, REGION_TO_SOURCES } = require(path.join(root, 'frontend/lib/default-sources.ts'));
const entries = [];
for (const {country, outlets} of Object.values(manualOutletSeedCatalog)) {
  for (const {name, websiteUrl, feeds} of outlets) for (const feed of feeds) {
    entries.push({name, url:validateRssUrl(feed.url), category:feed.label, country:country.code, website:validateRssUrl(websiteUrl)});
  }
}
for (const {id,name,url,category,region} of DEFAULT_SOURCES) {
  const regions = Object.keys(REGION_TO_SOURCES).filter(key => REGION_TO_SOURCES[key].includes(id));
  if (region && !regions.includes(region)) regions.push(region);
  entries.push({name, url:validateRssUrl(url), category, country:'ES', ...(regions.length ? {regions} : {})});
}
const file = path.join(root, 'backend/src/infrastructure/external/rss-directory.json');
const content = '[\n' + entries.map(row => '  ' + JSON.stringify(row)).join(',\n') + '\n]\n';
if (process.argv.includes('--check')) {
  if (fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== content) throw Error('Run node tools/admin/build-rss-directory.cjs');
} else fs.writeFileSync(file, content);
console.log('Public RSS references:', entries.length);
