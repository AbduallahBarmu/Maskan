/** A short wait so loading states can be seen while the backend is a mock. */
export function mockLatency(ms = 600): Promise<void> {
  if (process.env.NODE_ENV === 'test') return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}
