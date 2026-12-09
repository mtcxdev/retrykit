import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { retry } from '../dist/esm/index.js';
const failure = new Error('temporary');
test('success without retry', async () => assert.equal(await retry(() => 42), 42));
test('eventual success and attempt numbering', async () => {
  const seen = [];
  const value = await retry(({ attempt }) => { seen.push(attempt); if (attempt < 3) throw failure; return 'ok'; }, { retries: 2, delay: 0 });
  assert.equal(value, 'ok'); assert.deepEqual(seen, [1, 2, 3]);
});
test('exhaustion preserves original error', async () => {
  let count = 0;
  await assert.rejects(retry(() => { count++; throw failure; }, { retries: 2, delay: 0 }), e => e === failure);
  assert.equal(count, 3);
});
test('zero retries', async () => {
  let count = 0;
  await assert.rejects(retry(() => { count++; throw failure; }, { retries: 0 }), e => e === failure);
  assert.equal(count, 1);
});
test('predicate can stop retries', async () => {
  await assert.rejects(retry(() => { throw failure; }, { shouldRetry: async () => false, onRetry: () => assert.fail() }), e => e === failure);
});
for (const [strategy, expected] of [['fixed',[1,1,1]],['linear',[1,2,3]],['exponential',[1,2,3]]]) {
  test(`${strategy} delays and cap`, async () => {
    const delays = [];
    await assert.rejects(retry(() => { throw failure; }, { retries: 3, delay: 1, maxDelay: 3, strategy, onRetry: (_, c) => { delays.push(c.delay); assert.equal(c.retriesLeft, 4 - c.attempt); } }), e => e === failure);
    assert.deepEqual(delays, expected);
  });
}
test('full jitter stays within cap', async () => {
  await assert.rejects(retry(() => { throw failure; }, { retries: 3, delay: 5, maxDelay: 2, jitter: 'full', onRetry: (_, c) => assert.ok(c.delay >= 0 && c.delay <= 2) }), e => e === failure);
});
test('pre-aborted signal prevents invocation', async () => {
  const controller = new AbortController(); controller.abort(failure);
  await assert.rejects(retry(() => assert.fail(), { signal: controller.signal }), e => e === failure);
});
test('abort during delay', async () => {
  const controller = new AbortController(); let count = 0;
  await assert.rejects(retry(() => { count++; throw failure; }, { signal: controller.signal, delay: 30000, onRetry: () => { setTimeout(() => controller.abort(failure), 5); } }), e => e === failure);
  assert.equal(count, 1);
});
test('abort pending operation promptly', async () => {
  const controller = new AbortController();
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  const pending = retry(() => { started(); return new Promise(() => {}); }, { signal: controller.signal });
  await ready; controller.abort(failure); await assert.rejects(pending, e => e === failure);
});
test('callback errors propagate', async () => {
  const hookError = new Error('hook');
  await assert.rejects(retry(() => { throw failure; }, { onRetry: () => { throw hookError; } }), e => e === hookError);
});
test('invalid options rejected before work', async () => {
  for (const options of [{ retries: -1 }, { delay: Infinity }, { maxDelay: 2147483648 }, { strategy: 'bad' }, { jitter: 'bad' }]) await assert.rejects(retry(() => assert.fail(), options));
});
test('CommonJS entry point works', async () => {
  const require = createRequire(import.meta.url); const cjs = require('../dist/cjs/index.js');
  assert.equal(await cjs.retry(() => 'cjs'), 'cjs');
});
