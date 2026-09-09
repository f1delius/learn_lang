import { gzipSync, strToU8 } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { examplesDb } from './db'
import { loadExamples } from './load'
import { lookupExample } from './lookup'

const UTF = [
  'A: 猫が好きです。\tI like cats.#ID=1_1',
  'B: 猫(ねこ) が 好き です',
  'A: 私は猫を飼っています。\tI have a cat.#ID=1_2',
  'B: 私(わたし) は 猫(ねこ) を 飼う{飼っています}',
  '',
].join('\n')

function fakeFetcher(map: Record<string, Uint8Array | number>): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL) => {
    const hit = map[String(input)]
    if (typeof hit === 'number' || hit == null) {
      return new Response('nope', { status: typeof hit === 'number' ? hit : 404 })
    }
    return new Response(hit as unknown as BodyInit, {
      status: 200,
      headers: { 'content-length': String(hit.length) },
    })
  }) as unknown as typeof fetch
}

const url = '/examples/examples.utf.gz'

beforeEach(async () => {
  await Promise.all([examplesDb.examples.clear(), examplesDb.exampleMeta.clear()])
})

describe('loadExamples', () => {
  it('downloads a gzipped file, parses it, records meta, and is queryable', async () => {
    const phases: string[] = []
    await loadExamples((p) => phases.push(p.phase), {
      fetcher: fakeFetcher({ [url]: gzipSync(strToU8(UTF)) }),
      url,
    })

    const meta = await examplesDb.exampleMeta.get('singleton')
    expect(meta).toMatchObject({ headwordCount: expect.any(Number) })
    expect(meta!.headwordCount).toBeGreaterThan(0)
    expect(phases).toContain('done')

    expect((await lookupExample('猫'))?.jp).toBe('猫が好きです。')
  })

  it('throws a helpful error when the asset is missing', async () => {
    await expect(
      loadExamples(() => {}, { fetcher: fakeFetcher({ [url]: 404 }), url }),
    ).rejects.toThrow(/examples:fetch/)
    expect(await examplesDb.exampleMeta.get('singleton')).toBeUndefined()
  })
})
