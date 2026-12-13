import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const CLEANUP_TIMEOUT_MS = 2_000;
const INSPECTION_TIMEOUT_MS = 500;
const INSPECTION_INTERVAL_MS = 25;
const MAX_CAPTURE_BYTES = 8 * 1024 * 1024;
const PS_SNAPSHOT_BYTES = 1024 * 1024;

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

function groupIsLive(pid) {
  if (!signalGroup(pid, 0)) return false;
  // Orphaned zombies may be waiting on the system reaper. They do not execute
  // or own a Cargo target lock, so exclude them from the cleanup check.
  const result = spawnSync('ps', ['-ax', '-o', 'pgid=', '-o', 'stat='], {
    encoding: 'utf8', timeout: INSPECTION_TIMEOUT_MS, maxBuffer: PS_SNAPSHOT_BYTES,
  });
  if (result.error || result.status !== 0) {
    throw new Error('could not verify the stopped build process group', { cause: result.error });
  }
  return result.stdout.trim().split('\n').some((line) => {
    const [group, state] = line.trim().split(/\s+/u);
    return group === String(pid) && !state?.startsWith('Z');
  });
}

function killWindowsTree(pid) {
  // Run Windows' tree termination while the wrapper still owns its descendants.
  // Killing just the wrapper first would leave Cargo and compiler processes behind.
  const result = spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], {
    stdio: 'ignore', windowsHide: true, timeout: CLEANUP_TIMEOUT_MS,
  });
  if (result.error || result.status !== 0) {
    throw new Error('Windows did not confirm build process-tree termination', { cause: result.error });
  }
}

async function stopBuild(child, completion) {
  const pid = child.pid;
  const windows = process.platform === 'win32';
  if (pid) {
    if (windows) killWindowsTree(pid);
    else signalGroup(pid, 'SIGKILL');
  }
  const deadline = performance.now() + CLEANUP_TIMEOUT_MS;
  let timer;
  try {
    await Promise.race([completion, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('build wrapper did not exit after termination')), CLEANUP_TIMEOUT_MS);
    })]);
    if (pid && !windows) {
      while (groupIsLive(pid)) {
        if (performance.now() >= deadline) throw new Error('build processes remained alive after termination');
        signalGroup(pid, 'SIGKILL');
        await delay(INSPECTION_INTERVAL_MS);
      }
    }
  } finally {
    clearTimeout(timer);
  }
}

/** Run a scoped build; a timeout or cancellation owns the whole process tree. */
export async function runBoundedBuild(command, args, { cwd, env, timeout, capture = false, signal } = {}) {
  if (!Number.isSafeInteger(timeout) || timeout <= 0 || timeout > 2 ** 31 - 1) {
    throw new RangeError('build timeout must be a positive timer interval in milliseconds');
  }
  signal?.throwIfAborted();
  const child = spawn(command, args, {
    cwd,
    env,
    detached: process.platform !== 'win32',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
  const completion = new Promise((resolve) => {
    child.once('error', (error) => resolve({ error }));
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  let stop;
  const stopped = new Promise((resolve) => { stop = (reason) => resolve({ stopped: reason }); });
  const cancel = () => stop(signal.reason instanceof Error ? signal.reason : new Error('interrupted'));
  const timer = setTimeout(() => stop(new Error(`timed out after ${timeout} ms`)), timeout);
  signal?.addEventListener('abort', cancel, { once: true });

  const chunks = [];
  let size = 0;
  child.stdout?.on('data', (chunk) => {
    size += chunk.length;
    if (size <= MAX_CAPTURE_BYTES) chunks.push(chunk);
    else stop(new Error('build output exceeded the capture limit'));
  });

  const invocation = `${command} ${args.join(' ')}`;
  try {
    const result = await Promise.race([completion, stopped]);
    if (result.stopped) {
      try {
        await stopBuild(child, completion);
      } catch (error) {
        // Never claim that cleanup succeeded when the platform could not
        // confirm it, or wait forever on an inherited output stream.
        child.stdout?.destroy();
        child.unref();
        throw new Error(`${invocation} failed: ${result.stopped.message}; cleanup not confirmed: ${error.message}`);
      }
      throw new Error(`${invocation} failed: ${result.stopped.message}; stopped build processes`);
    }
    if (result.error || result.code !== 0) {
      throw new Error(`${invocation} failed: ${result.error?.message ?? result.code ?? result.signal}`);
    }
    return Buffer.concat(chunks).toString('utf8');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
