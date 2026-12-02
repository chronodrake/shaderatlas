import { describe, expect, it } from 'vitest';
import { paramSchema, effectSchema } from '@/lib/validation/effect';
import { canRead, editable, hasRole, transitions } from '@/lib/auth/policy';
import { searchSchema } from '@/lib/search/params';
import { sourceFor } from '@/runtime/fullscreen/graph';
import { makeBrief } from '@/lib/brief';
import { header } from '@/runtime/fullscreen/shader';
import raw from '../../content/seed/volumetric-cloud.json';
const sample = {
  ...raw,
  passes: [
    {
      ...raw.passes[0],
      wgsl: 'fn shade(uv:vec2f)->vec4f{return vec4f(uv,0,1);}',
      glsl: undefined,
    },
  ],
};
describe('effect contracts', () => {
  it('accepts valid seed fields and rejects invalid slugs, licenses and channel targets', () => {
    expect(effectSchema.safeParse(sample).success).toBe(true);
    expect(
      effectSchema.safeParse({ ...sample, slug: 'bad/test' }).success,
    ).toBe(false);
    expect(
      effectSchema.safeParse({ ...sample, license: 'CC-BY-NC-SA-4.0' }).success,
    ).toBe(false);
    expect(
      effectSchema.safeParse({
        ...sample,
        passes: [{ ...sample.passes[0], channels: [{ source: 'A' }] }],
      }).success,
    ).toBe(false);
  });
  it('links to complete code when the brief cannot embed a large shader', () => {
    const effect = effectSchema.parse({
      ...sample,
      passes: [
        {
          ...sample.passes[0],
          wgsl: sample.passes[0].wgsl + '// ' + 'x'.repeat(25_000),
        },
      ],
    });
    const brief = makeBrief(effect);
    expect(brief).toContain('/effects/volumetric-cloud?tab=code');
    expect(brief.length).toBeLessThanOrEqual(20_000);
  });
  it('enforces scalar and vector default bounds', () => {
    expect(
      paramSchema.safeParse({ ...sample.params[0], default: 2 }).success,
    ).toBe(false);
    expect(
      paramSchema.safeParse({ ...sample.params[3], default: [0, 0] }).success,
    ).toBe(false);
  });
  it('validates pagination and filter tokens', () => {
    expect(
      searchSchema.parse({ page: '2', commercial: 'false' }),
    ).toMatchObject({ page: 2, limit: 20, sort: 'relevance' });
    for (const q of [
      { limit: '51' },
      { page: '0' },
      { engine: 'unknown' },
      { commercial: 'yes' },
    ])
      expect(searchSchema.safeParse(q).success).toBe(false);
  });
  it('keeps ownership policies and terminal decisions separate', () => {
    expect(hasRole('viewer', 'contributor')).toBe(false);
    expect(hasRole('contributor', 'reviewer')).toBe(false);
    expect(hasRole('admin', 'reviewer')).toBe(true);
    expect(
      canRead(
        { id: 'r', name: null, email: 'r', role: 'reviewer' },
        { submittedBy: 'c', reviewerId: 'x' },
      ),
    ).toBe(false);
    expect(editable('changes_requested')).toBe(true);
    expect(editable('approved')).toBe(false);
    expect(transitions.approved).toEqual([]);
    expect(transitions.submitted).toEqual(['in_review', 'draft']);
  });
  it('routes earlier channels to current and self or future to history', () => {
    const pass = effectSchema.parse(sample).passes![0];
    const p = {
      ...pass,
      id: 'B' as const,
      channels: [
        { source: 'A' as const },
        { source: 'B' as const },
        { source: 'D' as const },
        { source: 'none' as const },
      ],
    };
    expect([0, 1, 2, 3].map((i) => sourceFor(p, i))).toEqual([
      { id: 'A', history: false },
      { id: 'B', history: true },
      { id: 'D', history: true },
      null,
    ]);
    expect(header(effectSchema.parse(sample).params)).toContain(
      'uCoverage: vec4f',
    );
  });
});
