export type Strategy = 'fixed' | 'linear' | 'exponential';
export type Jitter = 'none' | 'full';
export interface RetryContext {
  /** One-based number of the failed attempt. */
  attempt: number;
  retriesLeft: number;
  signal?: AbortSignal;
}
export interface RetryOptions {
  /** Additional attempts after the first (default: 3). */
  retries?: number;
  delay?: number;
  maxDelay?: number;
  strategy?: Strategy;
  jitter?: Jitter;
  signal?: AbortSignal;
  shouldRetry?: (error: unknown, context: RetryContext) => boolean | Promise<boolean>;
  onRetry?: (error: unknown, context: RetryContext & { delay: number }) => void | Promise<void>;
}
const MAX_TIMER = 2_147_483_647;
function checkNumber(name: string, value: number, max: number): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > max) {
    throw new RangeError(`${name} must be a nonnegative integer <= ${max}`);
  }
}
function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');
}
/** Race the work with cancellation; the underlying work must cooperate to stop. */
async function abortable<T>(work: () => T | PromiseLike<T>, signal?: AbortSignal): Promise<T> {
  checkAbort(signal);
  if (!signal) return await work();
  return new Promise<T>((resolve, reject) => {
    const abort = () => { cleanup(); reject(signal.reason ?? new DOMException('Aborted', 'AbortError')); };
    const cleanup = () => signal.removeEventListener('abort', abort);
    signal.addEventListener('abort', abort, { once: true });
    Promise.resolve().then(() => { checkAbort(signal); return work(); }).then(
      value => { cleanup(); resolve(value); },
      error => { cleanup(); reject(error); },
    );
  });
}
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  checkAbort(signal);
  if (ms === 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = () => signal?.removeEventListener('abort', abort);
    const timer = setTimeout(() => { cleanup(); resolve(); }, ms);
    const abort = () => { clearTimeout(timer); cleanup(); reject(signal?.reason ?? new DOMException('Aborted', 'AbortError')); };
    signal?.addEventListener('abort', abort, { once: true });
  });
}
/** Retry an explicitly supplied operation. Ensure repeated execution is safe. */
export async function retry<T>(operation: (context: { attempt: number; signal?: AbortSignal }) => T | PromiseLike<T>, options: RetryOptions = {}): Promise<T> {
  const { retries = 3, delay = 1000, maxDelay = 30000, strategy = 'exponential', jitter = 'none', signal, shouldRetry, onRetry } = options;
  checkNumber('retries', retries, Number.MAX_SAFE_INTEGER - 1);
  checkNumber('delay', delay, MAX_TIMER);
  checkNumber('maxDelay', maxDelay, MAX_TIMER);
  if (!['fixed', 'linear', 'exponential'].includes(strategy)) throw new TypeError('Invalid strategy');
  if (!['none', 'full'].includes(jitter)) throw new TypeError('Invalid jitter');
  for (let attempt = 1; ; attempt++) {
    checkAbort(signal);
    try {
      const value = await abortable(() => operation({ attempt, signal }), signal);
      checkAbort(signal);
      return value;
    } catch (error) {
      checkAbort(signal);
      if (attempt > retries) throw error;
      const context = { attempt, retriesLeft: retries - attempt + 1, signal };
      if (shouldRetry && !await abortable(() => shouldRetry(error, context), signal)) throw error;
      const factor = strategy === 'fixed' ? 1 : strategy === 'linear' ? attempt : 2 ** (attempt - 1);
      const capped = delay === 0 ? 0 : Math.min(maxDelay, delay * factor);
      const wait = jitter === 'full' ? Math.floor(Math.random() * (capped + 1)) : capped;
      if (onRetry) await abortable(() => onRetry(error, { ...context, delay: wait }), signal);
      await sleep(wait, signal);
    }
  }
}
