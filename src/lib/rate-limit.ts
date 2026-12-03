// In-memory rate limiter using sliding window

interface RateLimitEntry {
  timestamps: number[];
}

const rateLimitMap = new Map<string, RateLimitEntry>();

// Clean up old entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitMap.entries()) {
    entry.timestamps = entry.timestamps.filter(t => now - t < 60000);
    if (entry.timestamps.length === 0) {
      rateLimitMap.delete(key);
    }
  }
}, 5 * 60 * 1000);

export function checkRateLimit(apiKeyId: string, limit: number): { allowed: boolean; remaining: number; resetIn: number } {
  const now = Date.now();
  const windowMs = 60000; // 1 minute window

  let entry = rateLimitMap.get(apiKeyId);
  if (!entry) {
    entry = { timestamps: [] };
    rateLimitMap.set(apiKeyId, entry);
  }

  // Remove timestamps outside the window
  entry.timestamps = entry.timestamps.filter(t => now - t < windowMs);

  const remaining = Math.max(0, limit - entry.timestamps.length);
  const oldestInWindow = entry.timestamps.length > 0 ? entry.timestamps[0] : now;
  const resetIn = Math.max(0, Math.ceil((oldestInWindow + windowMs - now) / 1000));

  if (entry.timestamps.length >= limit) {
    return { allowed: false, remaining: 0, resetIn };
  }

  entry.timestamps.push(now);
  return { allowed: true, remaining: remaining - 1, resetIn };
}

export function resetRateLimit(apiKeyId: string): void {
  rateLimitMap.delete(apiKeyId);
}
