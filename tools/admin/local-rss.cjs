'use strict';
// MBA's local HTTP server retains its closed outbound policy. Only a public
// RSS URL crosses stdin, never DB credentials, a token or a user-supplied command.
const cp = require('node:child_process');
const {validateRssUrl, fetchRssXml} = require('./rss.cjs');
const settings = require('../local/settings.cjs');

async function fetchLocalRssXml(value) {
  const url = validateRssUrl(value);
  settings.requireLocalDatabase('mba');
  const id = process.env.VERITY_UAT_SESSION;
  settings.session(id);
  if (process.env.BIAS_AI_PROVIDER !== 'disabled' || process.env.VERITY_UAT_OFFLINE_AI !== 'true' ||
      process.env.VERITY_AI_ENABLED !== 'false') throw Error('Offline MBA required');
  const xml = await new Promise((resolve, reject) => {
    const env = {VERITY_RSS_XML:'1'};
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    const failure = () => reject(new Error('RSS_NETWORK'));
    const child = cp.execFile(process.execPath, [__filename], {
      env, windowsHide:true, timeout:13000, maxBuffer:2*1024*1024, encoding:'utf8',
    }, (error, stdout) => error ? failure() : resolve(stdout));
    child.stdin.on('error', failure);
    child.stdin.end(url);
  });
  settings.session(id);
  return xml;
}
module.exports = {fetchLocalRssXml};
if (require.main === module) {
  if (process.env.VERITY_RSS_XML !== '1' || process.argv.length !== 2) process.exit(1);
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    input += chunk;
    if (input.length > 2048) process.exit(1);
  });
  process.stdin.on('end', () => {
    fetchRssXml(input).then(xml => process.stdout.write(xml)).catch(() => {process.exitCode = 1;});
  });
}
