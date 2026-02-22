/**
 * Retry utility with exponential backoff
 * Provides configurable retry logic for API calls and other operations
 */

export interface RetryOptions {
  /** Maximum number of retry attempts */
  maxAttempts?: number;
  /** Base delay in milliseconds */
  baseDelay?: number;
  /** Maximum delay in milliseconds */
  maxDelay?: number;
  /** Backoff multiplier (default: 2 for exponential backoff) */
  backoffMultiplier?: number;
  /** Whether to add jitter to prevent thundering herd */
  jitter?: boolean;
  /** Custom function to determine if an error is retryable */
  isRetryable?: (error: unknown) => boolean;
  /** Callback called before each retry attempt */
  onRetry?: (attempt: number, error: unknown) => void;
}

/**
 * Default retry options
 */
const defaultRetryOptions: Required<RetryOptions> = {
  maxAttempts: 3,
  baseDelay: 1000,
  maxDelay: 30000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: (error: unknown) => {
    // Retry on network errors and 5xx errors
    if (error instanceof Error) {
      const errorMessage = error.message.toLowerCase();
      return (
        errorMessage.includes('network') ||
        errorMessage.includes('timeout') ||
        errorMessage.includes('econnrefused') ||
        errorMessage.includes('etimedout')
      );
    }
    return false;
  },
  onRetry: () => {},
};

/**
 * Calculate delay with exponential backoff and optional jitter
 *
 * @param attempt - The attempt number (0-indexed)
 * @param options - Retry options
 * @returns Delay in milliseconds
 */
function calculateDelay(attempt: number, options: Required<RetryOptions>): number {
  // Calculate exponential backoff: baseDelay * (backoffMultiplier ^ attempt)
  const exponentialDelay = options.baseDelay * Math.pow(options.backoffMultiplier, attempt);

  // Cap at max delay
  let delay = Math.min(exponentialDelay, options.maxDelay);

  // Add jitter to prevent thundering herd (random +/- 25%)
  if (options.jitter) {
    const jitterAmount = delay * 0.25;
    const randomOffset = (Math.random() * 2 - 1) * jitterAmount; // -jitterAmount to +jitterAmount
    delay = delay + randomOffset;
  }

  // Ensure delay is at least 1ms and not negative
  return Math.max(1, Math.floor(delay));
}

/**
 * Sleep for a specified number of milliseconds
 *
 * @param ms - Milliseconds to sleep
 * @returns Promise that resolves after the delay
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry an async function with exponential backoff
 *
 * @param fn - Async function to retry
 * @param options - Retry options
 * @returns Promise that resolves with the result of the function
 * @throws The last error if all attempts fail
 *
 * @example
 * ```typescript
 * const result = await retry(
 *   async () => await apiCall(),
 *   { maxAttempts: 5, baseDelay: 2000 }
 * );
 * ```
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts: Required<RetryOptions> = {
    maxAttempts: options.maxAttempts ?? defaultRetryOptions.maxAttempts,
    baseDelay: options.baseDelay ?? defaultRetryOptions.baseDelay,
    maxDelay: options.maxDelay ?? defaultRetryOptions.maxDelay,
    backoffMultiplier: options.backoffMultiplier ?? defaultRetryOptions.backoffMultiplier,
    jitter: options.jitter ?? defaultRetryOptions.jitter,
    isRetryable: options.isRetryable ?? defaultRetryOptions.isRetryable,
    onRetry: options.onRetry ?? defaultRetryOptions.onRetry,
  };

  let lastError: unknown;

  for (let attempt = 0; attempt < opts.maxAttempts; attempt++) {
    try {
      // Attempt the operation
      const result = await fn();
      return result;
    } catch (error) {
      lastError = error;

      // Check if this is the last attempt or if error is not retryable
      const isLastAttempt = attempt === opts.maxAttempts - 1;
      const canRetry = opts.isRetryable(error);

      if (isLastAttempt || !canRetry) {
        throw error;
      }

      // Calculate delay and sleep before retry
      const delay = calculateDelay(attempt, opts);

      // Call onRetry callback if provided
      opts.onRetry(attempt + 1, error);

      // Sleep before next attempt
      await sleep(delay);
    }
  }

  // This should never be reached, but TypeScript needs it
  throw lastError;
}

/**
 * Retry a synchronous function with exponential backoff
 *
 * @param fn - Synchronous function to retry
 * @param options - Retry options
 * @returns Promise that resolves with the result of the function
 * @throws The last error if all attempts fail
 *
 * @example
 * ```typescript
 * const result = await retrySync(
 *   () => fs.readFileSync(filePath),
 *   { maxAttempts: 3 }
 * );
 * ```
 */
export async function retrySync<T>(
  fn: () => T,
  options: RetryOptions = {}
): Promise<T> {
  return retry(async () => fn(), options);
}

/**
 * Create a retryable version of an async function
 *
 * @param fn - Async function to make retryable
 * @param defaultOptions - Default retry options for this function
 * @returns A wrapped function that will retry on failure
 *
 * @example
 * ```typescript
 * const retryableFetch = makeRetryable(fetch, { maxAttempts: 3 });
 * const response = await retryableFetch('https://api.example.com');
 * ```
 */
export function makeRetryable<TArgs extends unknown[], TReturn>(
  fn: (...args: TArgs) => Promise<TReturn>,
  defaultOptions: RetryOptions = {}
): (...args: TArgs) => Promise<TReturn> {
  return async (...args: TArgs) => {
    return retry(() => fn(...args), defaultOptions);
  };
}

/**
 * Retry with custom error predicate
 *
 * @param fn - Async function to retry
 * @param isRetryable - Function that returns true if error should be retried
 * @param options - Retry options
 * @returns Promise that resolves with the result of the function
 *
 * @example
 * ```typescript
 * const result = await retryWithPredicate(
 *   async () => await apiCall(),
 *   (error) => error.status === 429, // Retry on rate limit
 *   { maxAttempts: 5 }
 * );
 * ```
 */
export async function retryWithPredicate<T>(
  fn: () => Promise<T>,
  isRetryable: (error: unknown) => boolean,
  options: RetryOptions = {}
): Promise<T> {
  return retry(fn, { ...options, isRetryable });
}

export default retry;
