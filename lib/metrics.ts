/**
 * Application metrics collection
 * 
 * This module provides a simple interface for collecting application metrics.
 * In production, integrate with:
 * - Datadog (via datadog-metrics)
 * - Prometheus (via prom-client)
 * - CloudWatch (via aws-sdk)
 * - Axiom (via axiom-js)
 */

interface MetricData {
  name: string;
  value: number;
  timestamp: Date;
  tags?: Record<string, string>;
}

class MetricsCollector {
  private metrics: MetricData[] = [];
  private enabled: boolean;

  constructor() {
    this.enabled = process.env.METRICS_ENABLED === 'true';
  }

  /**
   * Record a counter metric (increments)
   */
  increment(name: string, value: number = 1, tags?: Record<string, string>) {
    if (!this.enabled) return;

    this.metrics.push({
      name: `counter.${name}`,
      value,
      timestamp: new Date(),
      tags,
    });

    // In production, send to metrics backend
    this.flush();
  }

  /**
   * Record a gauge metric (current value)
   */
  gauge(name: string, value: number, tags?: Record<string, string>) {
    if (!this.enabled) return;

    this.metrics.push({
      name: `gauge.${name}`,
      value,
      timestamp: new Date(),
      tags,
    });

    this.flush();
  }

  /**
   * Record a timing metric (duration in ms)
   */
  timing(name: string, duration: number, tags?: Record<string, string>) {
    if (!this.enabled) return;

    this.metrics.push({
      name: `timing.${name}`,
      value: duration,
      timestamp: new Date(),
      tags,
    });

    this.flush();
  }

  /**
   * Measure execution time of an async function
   */
  async measure<T>(
    name: string,
    fn: () => Promise<T>,
    tags?: Record<string, string>
  ): Promise<T> {
    const start = Date.now();
    try {
      const result = await fn();
      this.timing(name, Date.now() - start, tags);
      return result;
    } catch (error) {
      this.timing(name, Date.now() - start, { ...tags, error: 'true' });
      throw error;
    }
  }

  /**
   * Flush metrics to backend
   * In production, implement actual backend integration
   */
  private flush() {
    if (this.metrics.length === 0) return;

    // For now, just log in development
    if (process.env.NODE_ENV === 'development') {
      console.log('[Metrics]', this.metrics[this.metrics.length - 1]);
    }

    // TODO: Send to metrics backend (Datadog, Prometheus, etc.)
    // Example for Datadog:
    // dogstatsd.increment(metric.name, metric.value, metric.tags);

    // Clear old metrics (keep last 100)
    if (this.metrics.length > 100) {
      this.metrics = this.metrics.slice(-100);
    }
  }
}

// Export singleton instance
export const metrics = new MetricsCollector();

// Convenience functions
export const metricsHelpers = {
  // Track API request
  trackApiRequest: (
    endpoint: string,
    method: string,
    statusCode: number,
    duration: number
  ) => {
    metrics.increment('api.requests', 1, { endpoint, method, status: String(statusCode) });
    metrics.timing('api.duration', duration, { endpoint, method });
  },

  // Track video processing
  trackVideoProcessing: (videoId: string, duration: number, success: boolean) => {
    metrics.timing('video.processing', duration, {
      videoId,
      success: String(success),
    });
    metrics.increment(success ? 'video.success' : 'video.error', 1);
  },

  // Track AI summarization
  trackAiSummarization: (provider: string, duration: number, tokenCount?: number) => {
    metrics.timing('ai.summarization', duration, { provider });
    if (tokenCount) {
      metrics.gauge('ai.tokens', tokenCount, { provider });
    }
  },
};
