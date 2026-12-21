import { pathToFileURL } from 'node:url';

const outputByJob = {
  docs: 'docs',
  frontend: 'frontend',
  'frontend-checks': 'frontend',
  'frontend-report': 'frontend',
  rust: ['rust', 'rustVariants', 'desktop'],
  msrv: 'msrv',
  desktop: 'desktop',
};

export function requireSelectedChecks(jobs) {
  if (!jobs || typeof jobs !== 'object' || Array.isArray(jobs)) {
    throw new Error('Missing CI dependency results');
  }
  if (jobs.changes?.result !== 'success') {
    throw new Error(`changes: expected success, got ${jobs.changes?.result ?? 'missing'}`);
  }
  for (const name of Object.keys(jobs)) {
    if (name !== 'changes' && !Object.hasOwn(outputByJob, name)) {
      throw new Error(`Unexpected CI dependency: ${name}`);
    }
  }
  for (const [name, output] of Object.entries(outputByJob)) {
    const selections = [output].flat().map((flag) => {
      const value = jobs.changes.outputs?.[flag];
      if (value !== 'true' && value !== 'false') {
        throw new Error(`changes: invalid selection output ${flag}: ${value ?? 'missing'}`);
      }
      return value;
    });
    const expected = selections.includes('true') ? 'success' : 'skipped';
    const actual = jobs[name]?.result;
    if (actual !== expected) {
      throw new Error(`${name}: expected ${expected}, got ${actual ?? 'missing'}`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    requireSelectedChecks(JSON.parse(process.env.RESULTS));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
