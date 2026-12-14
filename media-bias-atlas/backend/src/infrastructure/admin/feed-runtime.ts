import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Parser from 'rss-parser';
import { fetchLocalRssXml } from '../../../../../tools/admin/local-rss.cjs';
import { fetchRssXml } from '../../../../../tools/admin/rss.cjs';
import { FeedCommandError } from '../../application/admin/feed-command';

export async function readRss(url: string) {
  const xml = process.env.VERITY_LOCAL_PERSISTENT === 'true'
    ? await fetchLocalRssXml(url)
    : await fetchRssXml(url);
  return new Parser().parseString(xml);
}

// Only the local manager measures disks. This API never calls Docker or a maintenance command.
export function checkFeedSpace() {
  if (process.env.VERITY_LOCAL_PERSISTENT !== 'true') return;
  try {
    const settings = require('../../../../../tools/local/settings.cjs');
    const storage = require('../../../../../tools/local/storage-policy.cjs');
    const location = settings.paths();
    const policy = storage.validatePolicy(JSON.parse(readFileSync(join(location.root, 'policy.json'), 'utf8')));
    const snapshot = JSON.parse(readFileSync(location.status, 'utf8'));
    const age = Date.now() - Date.parse(snapshot.checkedAt);
    const assessed = storage.assessSpace(snapshot.measurements, policy);
    if (snapshot.version === 'verity-local-storage-status/v1' && snapshot.profile === settings.PROFILE &&
        age >= 0 && age < 120000 && assessed.canIngest && snapshot.canIngest === true &&
        snapshot.state === assessed.state && snapshot.usedBytes === assessed.usedBytes) return;
  } catch { /* Invalid, stale or absent measurements block new ingestion. */ }
  throw new FeedCommandError(503, 'LOCAL_STORAGE_BLOCKED');
}

export async function withLocalWriter<T>(task: () => Promise<T>): Promise<T> {
  if (process.env.VERITY_LOCAL_PERSISTENT !== 'true') return task();
  require('../../../../../tools/local/settings.cjs').requireLocalDatabase('mba');
  try {
    return await require('../../../../../tools/local/locks.cjs').withWriter('rss', task, process.env, { wait: false });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'RSS_BUSY') {
      throw new FeedCommandError(409, 'OPERATION_IN_PROGRESS');
    }
    throw error;
  }
}
