/**
 * Ingest Routes - Cron Secret Middleware Tests
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express, { Application } from 'express';
import request from 'supertest';
import { createIngestRoutes } from '../../../../src/infrastructure/http/routes/ingest.routes';

const identity=vi.hoisted(()=>({verify:vi.fn(),account:vi.fn()}));
vi.mock('../../../../src/infrastructure/external/firebase.admin',()=>({firebaseAuth:{verifyIdToken:identity.verify,getUser:identity.account}}));
describe('Ingest Routes - Cron Secret plus verified capability', () => {
  let app: Application;
  const originalCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    process.env.CRON_SECRET = 'test-cron-secret';
    identity.verify.mockReset().mockResolvedValue({uid:'operator',admin:true,adminCapabilities:['sources.sync']});
    identity.account.mockReset().mockResolvedValue({uid:'operator',disabled:false,customClaims:{admin:true,adminCapabilities:['sources.sync']}});

    const mockController = {
      ingestNews: vi.fn(async (_req, res) => res.status(200).json({ success: true })),
      ingestAllNews: vi.fn(async (_req, res) => res.status(200).json({ success: true })),
      getIngestionStatus: vi.fn(async (_req, res) => res.status(200).json({ success: true })),
    };

    app = express();
    app.use(express.json());
    app.use('/api/ingest', createIngestRoutes(mockController as any));
  });

  afterEach(() => {
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
    vi.restoreAllMocks();
  });

  it('401 when x-cron-secret header is missing', async () => {
    const res = await request(app).post('/api/ingest/all').set('Authorization','Bearer signed');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, error: 'Unauthorized' });
  });

  it('410 for unaudited ingestion even if secret and capability match', async () => {
    const res = await request(app)
      .post('/api/ingest/all')
      .set('Authorization','Bearer signed')
      .set('x-cron-secret', 'test-cron-secret');

    expect(res.status).toBe(410);
    expect(res.body).toMatchObject({ success: false, error: { code: 'USE_FEED_MANAGEMENT' } });
  });
});

it('cron secret alone is no longer an operational identity',async()=>{
 const controller={ingestAllNews:vi.fn()},app=express();app.use('/api/ingest',createIngestRoutes(controller as never));
 expect((await request(app).post('/api/ingest/all').set('x-cron-secret','test-cron-secret')).status).toBe(401);expect(controller.ingestAllNews).not.toHaveBeenCalled();
});
