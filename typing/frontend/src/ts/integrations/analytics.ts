// Firebase analytics is not part of the self-hosted build: these are no-ops.

export async function logAnalyticsEvent(
  _eventName: string,
  _params?: Record<string, string>,
): Promise<void> {
  return undefined;
}

export async function activateAnalytics(): Promise<void> {
  return undefined;
}
