import { describe, it, expect, vi } from 'vitest';
import type { Request, Response } from 'express';
import { NewsRefreshController } from '../../../../src/infrastructure/http/controllers/news-refresh.controller';
function response() {
  const res = { setHeader: vi.fn(), status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res); res.json.mockReturnValue(res);
  return res;
}
describe('Reader RSS refresh', () => {
  it.each(['updated', 'cached', 'disabled'] as const)('reports %s without requiring a user or exposing internal errors', async status => {
    const data = { category: 'general', status, newArticles: 0, checkedAt: null, retryAfterSeconds: 30 };
    const execute = vi.fn().mockResolvedValue(data), controller = new NewsRefreshController({ execute }), res = response();
    await controller.refresh({ body: { category: 'general' } } as Request, res as unknown as Response);
    expect(execute).toHaveBeenCalledWith('general'); expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ success: true, data }); expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });
  it.each([{category:'local'}, {category:'favorites'}, {category:'https://private.invalid'}, {category:'general', force:true}, {category:'general', url:'http://127.0.0.1'}, {}, {category:['general']}, {category:'general', token:'fixture'}])('rejects unsupported input before scheduling work: %j', async body => {
    const execute = vi.fn(), controller = new NewsRefreshController({ execute }), res = response();
    await controller.refresh({ body } as Request, res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(400); expect(execute).not.toHaveBeenCalled();
  });
  it('returns retry information and conceals provider/database details on failure', async () => {
    const execute=vi.fn().mockRejectedValue(Object.assign(Error('private fixture database'),{retryAfterSeconds:17})), res=response();
    await new NewsRefreshController({execute}).refresh({body:{category:'espana'}} as Request,res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(503); expect(res.setHeader).toHaveBeenCalledWith('Retry-After','17');
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('private fixture');
  });
});
