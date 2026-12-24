import { availableParallelism, setPriority } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

/** On the main thread: shares jobs among worker threads, leaving three cores free and running at low priority so the computer stays usable. The script runs again inside each worker, where `serve` picks up the jobs. */
export async function spread<J, R>(url: string, jobs: J[]): Promise<R[]> {
  const queue = [...jobs], results: R[] = [];
  setPriority(10);
  await Promise.all(Array.from({ length: Math.min(queue.length, Math.max(1, availableParallelism() - 3)) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(url));
    const next = () => { const j = queue.shift(); if (j === undefined) { void w.terminate(); done(); } else w.postMessage(j); };
    w.on('message', (r: R) => { results.push(r); next(); });
    w.on('error', fail);
    next();
  })));
  return results;
}

/** On a worker thread: does one job at a time. Returns true if this is a worker. */
export function serve<J, R>(work: (job: J) => R): boolean {
  if (isMainThread) return false;
  parentPort!.on('message', (j: J) => parentPort!.postMessage(work(j)));
  return true;
}
