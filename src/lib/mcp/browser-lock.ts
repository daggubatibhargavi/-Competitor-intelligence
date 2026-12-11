// MCP uses a shared browser. Keep multi-step operations together.
let queue: Promise<unknown> = Promise.resolve();
export function withBrowserLock<T>(action: () => Promise<T>): Promise<T> {
  const result = queue.then(action, action);
  queue = result.catch(() => undefined);
  return result;
}
