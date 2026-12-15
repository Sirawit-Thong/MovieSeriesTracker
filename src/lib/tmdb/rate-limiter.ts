
import type { TmdbRateLimitConfig } from './types';

interface RequestTimestamp {
  timestamp: number;
}

export class TmdbRateLimiter {
  private requests: RequestTimestamp[] = [];
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(config: TmdbRateLimitConfig = { maxRequests: 40, windowMs: 10000 }) {
    this.maxRequests = config.maxRequests;
    this.windowMs = config.windowMs;
  }

  private getWaitTime(): number {
    const now = Date.now();
    
    this.requests = this.requests.filter(
      (req) => now - req.timestamp < this.windowMs
    );

    if (this.requests.length < this.maxRequests) {
      return 0;
    }

    const oldestRequest = this.requests[0];
    const timeSinceOldest = now - oldestRequest.timestamp;
    
    return Math.max(0, this.windowMs - timeSinceOldest);
  }

  /**
   * Acquire permission to make a request
   * Returns a promise that resolves when the request can be made
   */
  async acquire(): Promise<void> {
    const waitTime = this.getWaitTime();
    
    if (waitTime > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }

    this.requests.push({ timestamp: Date.now() });
  }

  getStatus(): { used: number; remaining: number; resetIn: number } {
    const now = Date.now();
    
    this.requests = this.requests.filter(
      (req) => now - req.timestamp < this.windowMs
    );

    const used = this.requests.length;
    const remaining = Math.max(0, this.maxRequests - used);
    
    let resetIn = 0;
    if (this.requests.length > 0) {
      const oldestRequest = this.requests[0];
      const timeSinceOldest = now - oldestRequest.timestamp;
      resetIn = Math.max(0, this.windowMs - timeSinceOldest);
    }

    return { used, remaining, resetIn };
  }

  reset(): void {
    this.requests = [];
  }
}

export const globalTmdbRateLimiter = new TmdbRateLimiter();

export default TmdbRateLimiter;
