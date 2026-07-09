import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';

const { saveToCloudMock } = vi.hoisted(() => ({ saveToCloudMock: vi.fn() }));
vi.mock('@/lib/cloud-history', () => ({ saveToCloud: saveToCloudMock }));

import { addRecord, listRecords, upsertRecord } from '@/lib/history';
import { persistDeckSnapshot } from '@/lib/deck-persistence';
import type { DeckPersistenceSnapshot } from '@/lib/deck-persistence';

const slide = {
  slideNumber: 1,
  slideType: 'content' as const,
  title: 'Slide',
  bulletPoints: ['Point'],
  imagePrompt: 'Image prompt',
  imageBase64: 'image',
  speakerNotes: 'Notes',
};

describe('deck persistence', () => {
  it('upserts a local IndexedDB record and retains model metadata', async () => {
    const id = `local-${crypto.randomUUID()}`;
    const base = {
      id,
      createdAt: 100,
      title: 'Original',
      slideCount: 1,
      visualStyle: 'clean',
      languageModel: 'gpt-4.1',
      imageModel: 'gpt-image-2',
      pptxBlob: new Blob(['one']),
      slides: [slide],
    };

    await upsertRecord(base);
    await upsertRecord({ ...base, title: 'Updated', pptxBlob: new Blob(['two']) });

    const records = await listRecords();
    const record = records.find((item) => item.id === id);
    expect(records.filter((item) => item.id === id)).toHaveLength(1);
    expect(record).toMatchObject({
      title: 'Updated',
      languageModel: 'gpt-4.1',
      imageModel: 'gpt-image-2',
    });
  });

  it('promotes the latest local snapshot when cloud creation finishes later', async () => {
    let finishCloudSave: ((id: string) => void) | undefined;
    saveToCloudMock.mockReturnValueOnce(new Promise<string>((resolve) => {
      finishCloudSave = resolve;
    }));
    const id = `race-${crypto.randomUUID()}`;
    const original = {
      id,
      createdAt: 200,
      title: 'Original',
      slideCount: 1,
      visualStyle: 'clean',
      pptxBlob: new Blob(['one']),
      slides: [slide],
    };

    await addRecord(original);
    await upsertRecord({ ...original, title: 'Latest', pptxBlob: new Blob(['two']) });
    finishCloudSave?.('cloud-race');

    await vi.waitFor(async () => {
      const records = await listRecords();
      expect(records.find((item) => item.id === 'cloud-race')?.title).toBe('Latest');
      expect(records.some((item) => item.id === id)).toBe(false);
    });
  });

  it('persists cloud snapshots through the existing PUT endpoint', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    const snapshot: DeckPersistenceSnapshot = {
      activeRecord: { id: 'cloud-1', source: 'cloud', createdAt: 100 },
      title: 'Deck',
      visualStyle: 'clean',
      languageModel: 'gpt-4.1',
      imageModel: 'gpt-image-2',
      slides: [slide],
      pptxBlob: new Blob(['pptx']),
    };

    await persistDeckSnapshot(snapshot, fetcher);

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe('/api/presentation/cloud-1');
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: 'PUT' });
    const body = JSON.parse(fetcher.mock.calls[0][1].body as string);
    expect(body.slides[0]).not.toHaveProperty('imagePrompt');
  });

  it('can retry a failed cloud save without invoking rebuild or AI endpoints', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response('failed', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const snapshot: DeckPersistenceSnapshot = {
      activeRecord: { id: 'cloud-2', source: 'cloud', createdAt: 100 },
      title: 'Deck',
      visualStyle: 'clean',
      languageModel: 'gpt-4.1',
      imageModel: 'gpt-image-2',
      slides: [slide],
      pptxBlob: new Blob(['pptx']),
    };

    await expect(persistDeckSnapshot(snapshot, fetcher)).rejects.toThrow('Cloud save failed');
    await persistDeckSnapshot(snapshot, fetcher);

    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/api/presentation/cloud-2',
      '/api/presentation/cloud-2',
    ]);
  });
});
