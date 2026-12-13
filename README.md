# RetryKit

Fail gracefully. Retry intelligently.

A small, dependency-free TypeScript utility for retrying asynchronous operations with configurable backoff and cancellation. No framework or service required.

## Architecture

**Runtime:** Dependency-free TypeScript library.

`src/index.ts` implements attempt orchestration, backoff, jitter, cancellation and hooks. TypeScript emits ESM, CommonJS and declarations; applications supply their own async operations and retry policy.

## Capabilities

Retry transient failures safely with bounded attempts and delay, abort pending work and customize retry decisions.

## Get started

```sh
git clone https://github.com/mtcxdev/retrykit.git
cd retrykit
npm install
npm test
npm pack
```

## Installation

The first release has not been published to npm. To try the implementation from source:

```sh
git clone https://github.com/mtcxdev/retrykit.git
cd retrykit
npm install
npm test
npm pack
```

Install the resulting tarball in a consuming project. The intended package name is `@mtcxdev/retrykit`; registry availability has not yet been verified.

## Quick start

```ts
import { retry } from '@mtcxdev/retrykit';

const result = await retry(async ({ signal }) => {
  const response = await fetch('https://api.example.com/data', { signal });
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}, { retries: 3, delay: 1000, strategy: 'exponential' });
```

Only wrap operations that are safe to repeat. This library does not infer HTTP methods, detect idempotency, or classify errors automatically. Use `shouldRetry` to exclude permanent errors. For writes, use an appropriate idempotency mechanism.

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| retries | 3 | Additional attempts after the first |
| delay | 1000 | Base delay in milliseconds |
| maxDelay | 30000 | Maximum delay in milliseconds |
| strategy | exponential | fixed, linear, or exponential |
| jitter | none | none or full (uniform integer from zero through the capped delay) |
| signal | — | AbortSignal for cancellation |
| shouldRetry | — | Sync/async predicate; false propagates the operation error |
| onRetry | — | Sync/async callback before each scheduled retry |

With a base delay of 1000 ms, fixed waits are 1s, 1s, 1s; linear waits are 1s, 2s, 3s; exponential waits are 1s, 2s, 4s, before applying the cap and optional jitter. Numeric options must be nonnegative safe integers; delays must fit the platform timer range.

Operations receive a one-based attempt number and optional signal. Hooks receive the failed attempt, retries remaining and signal; onRetry additionally receives the actual computed delay. Callback errors propagate without further retries. The final operation error is preserved.

## Cancellation

```ts
const controller = new AbortController();
const task = retry(({ signal }) => fetch('/api/data', { signal }), {
  signal: controller.signal
});
controller.abort();
await task; // rejects
```

Cancellation stops waiting and prevents new attempts, but cannot forcibly terminate work that ignores the signal. Pass the provided signal to cancellable APIs.

## Compatibility and development

ESM, CommonJS and TypeScript declarations are generated with TypeScript alone. Node.js 18+ is targeted; modern browsers and edge runtimes with standard timers and AbortSignal are intended to work, but are not separately tested yet.

```sh
npm install
npm test
npm run build
```

No runtime dependencies. MIT licensed.

## Support development

This project is MIT licensed. All implemented functionality is available without a donation, paid tier or license check. If it helps you, consider [sponsoring mtcxdev on GitHub](https://github.com/sponsors/mtcxdev) to support maintenance, documentation and future improvements. Sponsorship is entirely optional.
