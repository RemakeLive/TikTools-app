export function envWorkers(name: string, fallback = 2): number {
  const workers = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(workers) || workers < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return workers;
}

export function chromiumLaunch() {
  const executablePath = process.env.TIKTOOLS_TEST_CHROMIUM;
  return executablePath ? { executablePath } : {};
}
