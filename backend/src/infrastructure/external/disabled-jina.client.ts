import type { IJinaReaderClient } from '../../domain/services/jina-reader-client.interface';
import { AiDisabledError } from '../../domain/errors/infrastructure.error';

/** No provider construction, probing or fake content in the disabled operating mode. */
export class DisabledJinaClient implements IJinaReaderClient {
  async isAvailable(): Promise<boolean> { return false; }
  async scrapeUrl(_url: string): Promise<never> { throw new AiDisabledError('JinaReader'); }
}
