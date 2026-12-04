// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { isTransientConnectionError, waitFor } from './wait.ts';

const refused = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });

function clock() {
  let time = 0;
  return {
    now: () => time,
    sleep: (ms: number) => {
      time += ms;
      return Promise.resolve();
    },
  };
}

describe('waitFor', () => {
  it('retries while the database refuses connections', async () => {
    let calls = 0;
    const retries: unknown[] = [];
    await waitFor(
      () => {
        calls += 1;
        return calls < 4 ? Promise.reject(refused) : Promise.resolve();
      },
      { ...clock(), onRetry: (error) => retries.push(error) },
    );
    expect(calls).toBe(4);
    expect(retries).toHaveLength(3);
  });

  it('gives up after the timeout', async () => {
    let calls = 0;
    const ping = () => {
      calls += 1;
      return Promise.reject(refused);
    };
    await expect(waitFor(ping, { ...clock(), timeoutMs: 5_000 })).rejects.toBe(refused);
    // At 0, 1, 2, 3, 4 and 5 s.
    expect(calls).toBe(6);
  });

  it('does not retry a wrong password', async () => {
    const wrong = Object.assign(new Error('password authentication failed'), { code: '28P01' });
    let calls = 0;
    const ping = () => {
      calls += 1;
      return Promise.reject(wrong);
    };
    await expect(waitFor(ping, clock())).rejects.toBe(wrong);
    expect(calls).toBe(1);
  });
});

describe('isTransientConnectionError', () => {
  it('knows a database that is starting up', () => {
    expect(isTransientConnectionError({ code: '57P03' })).toBe(true);
    expect(isTransientConnectionError(new Error('x'))).toBe(false);
    expect(isTransientConnectionError(null)).toBe(false);
  });
});
