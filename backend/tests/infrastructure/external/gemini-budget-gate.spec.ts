import { describe, expect, it, vi } from 'vitest';
import { TokenTaximeter } from '../../../src/infrastructure/monitoring/token-taximeter';

const generateContent = vi.hoisted(() => vi.fn());
const embedContent = vi.hoisted(() => vi.fn());
const countTokens = vi.hoisted(() => vi.fn());
vi.mock('@google/generative-ai', () => ({ GoogleGenerativeAI: class {
  getGenerativeModel() { return { generateContent, embedContent, countTokens }; }
} }));

import { GeminiClient } from '../../../src/infrastructure/external/gemini.client';

describe('Verity lifetime AI budget at the SDK boundary', () => {
  it('reserves before a health request and adds an output bound', async () => {
    generateContent.mockResolvedValue({ response: { text: () => 'OK' } });
    let reserved = false;
    const client = new GeminiClient('offline-key', new TokenTaximeter(), { paidAiBudget: {
      dispatchVerityFlash: async <T>(input: { model: string; payload: unknown; grounding: boolean; maxOutputTokens: number },
        request: () => Promise<T>): Promise<T> => {
        reserved = true;
        expect(input.model).toBe('gemini-2.5-flash');
        expect(input.grounding).toBe(false);
        expect(input.maxOutputTokens).toBe(8192);
        return request();
      },
    } });
    expect(await client.isAvailable()).toBe(true);
    expect(reserved).toBe(true);
    expect(generateContent).toHaveBeenCalledWith(expect.objectContaining({
      generationConfig: { maxOutputTokens: 8192 },
    }));
  });

  it('does not call Gemini if the budget rejects and blocks legacy embedding', async () => {
    generateContent.mockClear(); embedContent.mockClear();
    const client = new GeminiClient('offline-key', new TokenTaximeter(), { paidAiBudget: {
      dispatchVerityFlash: async () => { throw new Error('Budget exhausted'); },
    } });
    expect(await client.isAvailable()).toBe(false);
    expect(generateContent).not.toHaveBeenCalled();
    const legacy = (client as unknown as { createModel: (params: { model: string }, grounding: boolean) =>
      { embedContent: (text: string) => Promise<unknown> } }).createModel({ model: 'text-embedding-004' }, false);
    expect(() => legacy.embedContent('sample')).toThrow('Legacy embedding has no approved cost profile');
    expect(embedContent).not.toHaveBeenCalled();
  });

  it('marks grounded calls for the larger reservation profile', async () => {
    generateContent.mockClear();
    generateContent.mockResolvedValue({ response: { text: () => 'OK' } });
    const calls: boolean[] = [];
    const client = new GeminiClient('offline-key', new TokenTaximeter(), { paidAiBudget: {
      dispatchVerityFlash: async <T>(input: { grounding: boolean }, request: () => Promise<T>): Promise<T> => {
        calls.push(input.grounding);
        return request();
      },
    } });
    const grounded = (client as unknown as { createModel: (params: { model: string }, grounding: boolean) =>
      { generateContent: (text: string) => Promise<unknown> } }).createModel({ model: 'gemini-2.5-flash' }, true);
    await grounded.generateContent('Pregunta de prueba');
    expect(calls).toEqual([true]);
    expect(generateContent).toHaveBeenCalledOnce();
  });

  it('rejects request formats and SDK methods without an approved profile', async () => {
    generateContent.mockClear();
    let reservations = 0;
    const client = new GeminiClient('offline-key', new TokenTaximeter(), { paidAiBudget: {
      dispatchVerityFlash: async () => { reservations++; throw new Error('unexpected dispatch'); },
    } });
    const model = (client as unknown as { createModel: (params: { model: string }, grounding: boolean) =>
      { generateContent: (value: unknown) => Promise<unknown>; countTokens: (value: string) => Promise<unknown> } })
      .createModel({ model: 'gemini-2.5-flash' }, false);

    expect(() => model.generateContent({ contents: [], tools: [{ googleSearch: {} }] }))
      .toThrow('Unbounded AI request format');
    expect(() => model.generateContent({ contents: [{ role: 'user', parts: [{ text: 'X' }] }],
      generationConfig: { maxOutputTokens: 8193 } })).toThrow('Unbounded AI output');
    expect(() => model.countTokens('X')).toThrow('Gemini operation has no approved cost profile');
    expect(reservations).toBe(0);
    expect(generateContent).not.toHaveBeenCalled();
    expect(countTokens).not.toHaveBeenCalled();
  });
});
