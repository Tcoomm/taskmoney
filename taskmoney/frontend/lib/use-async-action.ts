"use client";

import { useCallback, useState } from "react";

type AsyncActionOptions<T> = {
  minDurationMs?: number;
  onSuccess?: (result: T) => void;
  onError?: (error: unknown) => void;
  logErrors?: boolean;
};

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function useAsyncAction<T = void>(options: AsyncActionOptions<T> = {}) {
  const { minDurationMs = 400, onSuccess, onError, logErrors = true } = options;
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const run = useCallback(
    async (action: () => Promise<T>) => {
      const startedAt = Date.now();
      setLoading(true);
      setSuccess(false);
      try {
        const result = await action();
        const elapsed = Date.now() - startedAt;
        if (elapsed < minDurationMs) {
          await wait(minDurationMs - elapsed);
        }
        setSuccess(true);
        window.setTimeout(() => setSuccess(false), 900);
        onSuccess?.(result);
        return result;
      } catch (error) {
        if (process.env.NODE_ENV !== "production" && logErrors) {
          console.error(error);
        }
        onError?.(error);
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [logErrors, minDurationMs, onError, onSuccess]
  );

  return { loading, success, run };
}
