import { describe, expect, it } from 'vitest';

import { runCleanup, type Env } from '../src/index';

type Run = { sql: string; binds: unknown[] };

/** 假 D1：记录每条 SQL，按表名决定删了多少行。 */
function fakeDb(options: {
  config?: string | null;
  changes?: (sql: string, round: number) => number;
  failOn?: string;
} = {}) {
  const runs: Run[] = [];
  const rounds = new Map<string, number>();
  const db = {
    prepare(sql: string) {
      let binds: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          binds = args;
          return stmt;
        },
        async first<T>() {
          if (sql.includes('harness_pro_config')) return { value: options.config ?? null } as T;
          return null;
        },
        async run() {
          runs.push({ sql, binds });
          const table = /FROM\s+(\w+)/.exec(sql)?.[1] ?? sql;
          if (options.failOn && sql.includes(`FROM ${options.failOn}`)) throw new Error('boom');
          const round = rounds.get(table) ?? 0;
          rounds.set(table, round + 1);
          return { meta: { changes: options.changes ? options.changes(sql, round) : 0 } };
        },
        async all() {
          return { results: [] };
        },
      };
      return stmt;
    },
  };
  return { db: db as unknown as D1Database, runs };
}

function env(db: D1Database): Env {
  return { DB: db } as Env;
}

describe('runCleanup', () => {
  it('清理六张表，默认日志 7 天、AI 用量 30 天', async () => {
    const { db, runs } = fakeDb();
    const report = await runCleanup(env(db));

    expect(report.ok).toBe(true);
    expect(report.logDays).toBe(7);
    expect(report.aiUsageDays).toBe(30);
    expect(report.deleted).toEqual({
      probe: 0,
      usage: 0,
      aiUsage: 0,
      dailyFree: 0,
      sessions: 0,
      adminSessions: 0,
    });

    const deleted = runs.filter((r) => r.sql.startsWith('DELETE FROM'));
    expect(deleted.map((r) => /FROM\s+(\w+)/.exec(r.sql)?.[1])).toEqual([
      'harness_pro_probe',
      'harness_pro_usage',
      'harness_pro_ai_usage',
      'harness_pro_daily_free',
      'harness_pro_sessions',
      'harness_pro_admin_sessions',
    ]);
    // 探针/审计日志用 7 天前的时间戳，AI 用量用 30 天前。
    const probeCutoff = Number(deleted[0]!.binds[0]);
    const aiCutoff = Number(deleted[2]!.binds[0]);
    expect(Math.round((Date.now() / 1000 - probeCutoff) / 86400)).toBe(7);
    expect(Math.round((Date.now() / 1000 - aiCutoff) / 86400)).toBe(30);
    // 免费额度按东八区日期字符串比较，不是时间戳。
    expect(String(deleted[3]!.binds[0])).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('账号、快照、卡密、兑换记录、gists 一律不碰', async () => {
    const { db, runs } = fakeDb();
    await runCleanup(env(db));
    const touched = runs.map((r) => r.sql).join('\n');
    for (const table of [
      'harness_pro_users',
      'harness_pro_snapshots',
      'harness_pro_redeem_codes',
      'harness_pro_redeem_log',
      'harness_pro_gists',
      'harness_pro_credits',
      'harness_pro_membership',
    ]) {
      expect(touched).not.toContain(table);
    }
  });

  it('保留天数可以被 harness_pro_config 里的 cleanup 覆盖', async () => {
    const { db, runs } = fakeDb({ config: JSON.stringify({ logDays: 3, aiUsageDays: 90 }) });
    const report = await runCleanup(env(db));
    expect(report.logDays).toBe(3);
    expect(report.aiUsageDays).toBe(90);
    const deleted = runs.filter((r) => r.sql.startsWith('DELETE FROM'));
    expect(Math.round((Date.now() / 1000 - Number(deleted[0]!.binds[0])) / 86400)).toBe(3);
    expect(Math.round((Date.now() / 1000 - Number(deleted[2]!.binds[0])) / 86400)).toBe(90);
  });

  it('调用参数优先于配置，且非法值被夹紧', async () => {
    const { db } = fakeDb({ config: JSON.stringify({ logDays: 3 }) });
    expect((await runCleanup(env(db), { logDays: 10 })).logDays).toBe(10);
    // 超上限夹到 365，0 当作没传、回落到配置里的默认值。
    expect((await runCleanup(env(db), { logDays: 0, aiUsageDays: 999 })).aiUsageDays).toBe(365);
  });

  it('删满一批会继续删，直到不足一批为止', async () => {
    const { db, runs } = fakeDb({ changes: (_sql, round) => (round === 0 ? 400 : 5) });
    const report = await runCleanup(env(db));
    expect(report.deleted.probe).toBe(405);
    expect(runs.filter((r) => r.sql.includes('DELETE FROM harness_pro_probe')).length).toBe(2);
  });

  it('单张表出错时其他表照常清理，并标记失败', async () => {
    const { db } = fakeDb({ failOn: 'harness_pro_probe' });
    const report = await runCleanup(env(db));
    expect(report.ok).toBe(false);
    expect(report.deleted.probe).toBe(-1);
    expect(report.deleted.usage).toBe(0);
    expect(report.errors?.[0]).toContain('probe: boom');
  });

  it('把这次的结果记进 cleanup_last，方便确认 cron 真在跑', async () => {
    const { db, runs } = fakeDb();
    await runCleanup(env(db));
    const write = runs.find((r) => r.sql.includes('INSERT OR REPLACE INTO harness_pro_config'));
    expect(write).toBeTruthy();
    expect(write!.binds[0]).toBe('cleanup_last');
    expect(JSON.parse(String(write!.binds[1])).logDays).toBe(7);
  });
});
