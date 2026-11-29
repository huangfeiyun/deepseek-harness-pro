import { beforeEach, describe, expect, it } from 'vitest';
import { invalidatePricingCache, publicPricing, resolveModelBilling } from '../src/pricing';

const fallback = {
  mode: 'per_request',
  perRequest: 7,
  pricePerKToken: 0,
  tokenUnit: 1000,
  pricePerMinute: 0,
  timeUnitSec: 60,
};

function envWith(rules: unknown[]) {
  return {
    DB: {
      prepare() {
        return { all: async () => ({ results: rules }) };
      },
    },
  } as never;
}

function rule(patch: Record<string, unknown>) {
  return {
    id: 'r1',
    name: 'rule',
    kind: 'model',
    pattern: 'm1',
    mode: 'per_request',
    per_request: 5,
    price_per_k_token: 0,
    token_unit: 1000,
    price_per_minute: 0,
    time_unit_sec: 60,
    priority: 0,
    enabled: 1,
    note: '',
    created_at: 1,
    updated_at: 1,
    ...patch,
  };
}

describe('resolveModelBilling', () => {
  beforeEach(() => invalidatePricingCache());

  it('未命中任何规则时用全局默认', async () => {
    const env = envWith([rule({ kind: 'group', pattern: 'zzz-*' })]);
    const got = await resolveModelBilling(env, fallback, 'other-model');
    expect(got.billing.perRequest).toBe(7);
    expect(got.rule).toBeNull();
    expect(got.scopeKeys).toEqual(['model:other-model']);
  });

  it('单模型规则优先于分组规则', async () => {
    const env = envWith([
      rule({ id: 'g', kind: 'group', pattern: 'deepseek-*', per_request: 3 }),
      rule({ id: 'm', kind: 'model', pattern: 'deepseek-chat', per_request: 11 }),
    ]);
    const got = await resolveModelBilling(env, fallback, 'deepseek-chat');
    expect(got.billing.perRequest).toBe(11);
    expect(got.rule?.id).toBe('m');
    // 扣费顺序：模型额度 -> 分组额度 -> 全局
    expect(got.scopeKeys).toEqual(['model:deepseek-chat', 'group:g']);
  });

  it('分组通配匹配不到就回落默认', async () => {
    const env = envWith([rule({ kind: 'group', pattern: 'claude-*' })]);
    const got = await resolveModelBilling(env, fallback, 'gpt-4o');
    expect(got.billing.perRequest).toBe(7);
    expect(got.scopeKeys).toEqual(['model:gpt-4o']);
  });

  it('通配支持中间匹配', async () => {
    const env = envWith([rule({ kind: 'group', pattern: '*-preview', per_request: 2 })]);
    const got = await resolveModelBilling(env, fallback, 'o3-preview');
    expect(got.billing.perRequest).toBe(2);
  });

  it('按量与按时长规则带上自己的单位', async () => {
    const env = envWith([
      rule({ kind: 'model', pattern: 'tok', mode: 'per_token', price_per_k_token: 2, token_unit: 500 }),
      rule({ kind: 'model', pattern: 'tim', mode: 'per_time', price_per_minute: 4, time_unit_sec: 30 }),
    ]);
    const a = await resolveModelBilling(env, fallback, 'tok');
    expect(a.billing.mode).toBe('per_token');
    expect(a.billing.pricePerKToken).toBe(2);
    expect(a.billing.tokenUnit).toBe(500);
    const b = await resolveModelBilling(env, fallback, 'tim');
    expect(b.billing.mode).toBe('per_time');
    expect(b.billing.pricePerMinute).toBe(4);
    expect(b.billing.timeUnitSec).toBe(30);
  });

  it('inherit 模式沿用全局计费方式', async () => {
    const env = envWith([rule({ kind: 'model', pattern: 'x', mode: 'inherit', per_request: 9 })]);
    const got = await resolveModelBilling(env, { ...fallback, mode: 'per_token' }, 'x');
    expect(got.billing.mode).toBe('per_token');
    expect(got.billing.perRequest).toBe(9);
  });

  it('读表失败不抛错，退回全局', async () => {
    const env = {
      DB: {
        prepare() {
          throw new Error('d1 down');
        },
      },
    } as never;
    const got = await resolveModelBilling(env, fallback, 'anything');
    expect(got.billing.perRequest).toBe(7);
    expect(got.scopeKeys).toEqual(['model:anything']);
  });
});

describe('publicPricing', () => {
  beforeEach(() => invalidatePricingCache());

  it('把 inherit 折成实际计费方式', async () => {
    const env = envWith([rule({ kind: 'group', pattern: 'a-*', mode: 'inherit' })]);
    const got = await publicPricing(env, fallback);
    expect(got.default.perRequest).toBe(7);
    expect(got.rules[0].mode).toBe('per_request');
  });

  it('读表失败时返回空规则 + 默认价', async () => {
    const env = {
      DB: {
        prepare() {
          throw new Error('boom');
        },
      },
    } as never;
    const got = await publicPricing(env, fallback);
    expect(got.rules).toEqual([]);
    expect(got.default.perRequest).toBe(7);
  });
});
