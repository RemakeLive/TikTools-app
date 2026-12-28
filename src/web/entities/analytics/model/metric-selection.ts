import { inject, provide, type InjectionKey } from 'vue';
import { analyticsMetrics, type AnalyticsMetric } from '../lib/analytics-metrics.ts';

const availableMetrics: InjectionKey<readonly AnalyticsMetric[]> = Symbol('analytics-metrics');

export function provideAnalyticsMetrics(metrics: readonly AnalyticsMetric[]) {
  provide(availableMetrics, metrics);
}

export function useAnalyticsMetrics() {
  return inject(availableMetrics, analyticsMetrics);
}
