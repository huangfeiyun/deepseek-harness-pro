// 营销折扣与时间解析的边界测试。
//
// 为什么值得单独测：折扣直接影响钱。算错一点就是真金白银，
// 而且是「静默错」——用户只会觉得余额掉得不对劲，不会报错。
import { beforeEach, describe, expect, it } from 'vitest';

import { applyPromo, invalidatePromoCache, relayInfo } from '../src/extras';

type Row = { id: number; name: string; kind: string; scope: string; value: number; starts_at: number; ends_at: number; note: string };

function envWith(rows: Row[]) {
  return {
    DB: {
      prepare: () => ({
        bind: () => ({ all: async () => ({ results: rows }) }),
      }),
    },
  } as never;
}

function row(kind: string, value: number, scope = 'ai'): Row {
  const now = Math.floor(Date.now() / 1000);
  return { id: 1, name: 't', kind, scope, value, starts_at: now - 60, ends_at: now + 3600, note: '' };
}

beforeEach(() => invalidatePromoCache());

describe('applyPromo', () => {
  it('没有活动时按原价', async () => {
    const r = await applyPromo(envWith([]), 100);
    expect(r.cost).toBe(100);
    expect(r.promo).toBeNull();
  });

  it('限时免费直接归零', async () => {
    const r = await applyPromo(envWith([row('free', 0)]), 250);
    expect(r.cost).toBe(0);
    expect(r.promo?.kind).toBe('free');
  });

  it('三折按 30% 向上取整', async () => {
    const r = await applyPromo(envWith([row('discount', 30)]), 100);
    expect(r.cost).toBe(30);
  });

  it('折后带小数向上取整，不会少收', async () => {
    // 33 * 0.3 = 9.9 -> 10
    const r = await applyPromo(envWith([row('discount', 30)]), 33);
    expect(r.cost).toBe(10);
  });

  it('一折也不会抹成零（至少收 1）', async () => {
    const r = await applyPromo(envWith([row('discount', 10)]), 5);
    expect(r.cost).toBe(1);
  });

  it('多条活动取对用户最有利的一条，不叠加', async () => {
    const rows = [row('discount', 50), row('discount', 20)];
    const r = await applyPromo(envWith(rows), 100);
    // 五折 = 50，两折 = 20，应取 20（而不是 100*0.5*0.2）
    expect(r.cost).toBe(20);
  });

  it('scope 不是 ai 的活动不影响 AI 计费', async () => {
    const r = await applyPromo(envWith([row('free', 0, 'redeem')]), 80);
    expect(r.cost).toBe(80);
  });

  it('scope=all 的活动对 AI 生效', async () => {
    const r = await applyPromo(envWith([row('discount', 50, 'all')]), 80);
    expect(r.cost).toBe(40);
  });

  it('成本为 0 时不做折扣计算', async () => {
    const r = await applyPromo(envWith([row('free', 0)]), 0);
    expect(r.cost).toBe(0);
  });

  it('value 超出范围会被夹到 1..100', async () => {
    const r = await applyPromo(envWith([row('discount', 500)]), 100);
    // 500 夹到 100 -> 原价，不产生负数或超额
    expect(r.cost).toBe(100);
  });

  it('查库异常时按原价，绝不让请求失败', async () => {
    const broken = { DB: { prepare: () => ({ bind: () => ({ all: async () => { throw new Error('db down'); } }) }) } } as never;
    const r = await applyPromo(broken, 60);
    expect(r.cost).toBe(60);
  });
});

// ---------------------------------------------------------------- 对外模型清单
//
// 为什么值得测：/api/relay/info 和官网 /ai 页把模型名当「可以照抄去请求的 id」
// 公布给第三方。后台清单里管理员只写短名（丢 @cf/ 前缀）或大小写不一时，
// 第三方照抄会拿到上游的 Invalid model id —— 页面看着正常，实际不可用。
function envForRelay(configured: unknown[]) {
  const cfg = { configs: [{ id: 'cfg1', name: '测试线路', enabled: true, models: configured }] };
  const prepare = (sql: string) => {
    const stmt = {
      bind: () => stmt,
      all: async () => ({ results: [] }),
      first: async () => (sql.includes('harness_pro_config') ? { value: JSON.stringify(cfg) } : null),
      run: async () => ({ meta: { changes: 0 } }),
    };
    return stmt;
  };
  return { DB: { prepare } } as never;
}

const LIVE = [
  '@cf/ibm-granite/granite-4.0-h-micro',
  '@cf/daily-co/phonellm-mini-alpha-2',
  '@cf/google/gemma-4-26b-a4b-it',
  'glm-4.7-flash',
  'ZhipuAI/GLM-4.7-Flash',
];

describe('relayInfo 对外模型清单', () => {
  it('后台只写短名时补回 @cf/ 前缀', async () => {
    const info = await relayInfo(
      envForRelay([
        { name: '『日常够用』granite-4.0-h-micro' },
        { name: '『语言模型』phonellm-mini-alpha-2' },
        { name: '『深度思考』gemma-4-26b-a4b-it' },
      ]),
      'https://x.test',
      LIVE,
    );
    expect(info.models).toEqual([
      '@cf/ibm-granite/granite-4.0-h-micro',
      '@cf/daily-co/phonellm-mini-alpha-2',
      '@cf/google/gemma-4-26b-a4b-it',
    ]);
  });

  it('大小写不同也能解析到真实 id，并优先短 id', async () => {
    const info = await relayInfo(envForRelay([{ name: '『免费』GLM-4.7-Flash' }]), 'https://x.test', LIVE);
    expect(info.models).toEqual(['glm-4.7-flash']);
  });

  it('拿不到上游清单时保持原样，不会变成空', async () => {
    const info = await relayInfo(envForRelay([{ id: 'granite-4.0-h-micro' }]), 'https://x.test');
    expect(info.models).toEqual(['granite-4.0-h-micro']);
  });

  it('停用的条目不对外公布', async () => {
    const info = await relayInfo(
      envForRelay([{ id: '@cf/ibm-granite/granite-4.0-h-micro' }, { id: 'glm-4.7-flash', _off: true }]),
      'https://x.test',
      LIVE,
    );
    expect(info.models).toEqual(['@cf/ibm-granite/granite-4.0-h-micro']);
  });

  it('真实 id 本身就是清单里的条目时原样输出', async () => {
    const info = await relayInfo(envForRelay(['@cf/google/gemma-4-26b-a4b-it']), 'https://x.test', LIVE);
    expect(info.models).toEqual(['@cf/google/gemma-4-26b-a4b-it']);
  });
});
