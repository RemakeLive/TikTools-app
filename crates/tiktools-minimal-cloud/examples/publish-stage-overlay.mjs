// Optional owner-side example. The reviewed component is local to this adapter.
import { execFile } from 'node:child_process';
import { lstat, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { readOverlayStage } from './overlay-record.mjs';

const run = promisify(execFile);

const headline = {
  source: `<script setup>const props = defineProps(['text'])</script>
<template><h1>{{ props.text }}</h1></template>
<style>h1 { color: white; font-family: sans-serif }</style>`,
};

async function publish([compiler, publicDir, recordId, localId]) {
  if (!compiler || !isAbsolute(compiler) || !publicDir) {
    throw new Error('Expected the absolute Stage Engine CLI path, output directory, Cloud ID and existing local ID');
  }
  if (!(await lstat(publicDir)).isDirectory()) throw new Error('Select a real output directory');

  const { width, height, scene } = await readOverlayStage(recordId, localId);
  const layers = scene.layers.map((layer, index) => {
    return {
      id: layer.id, component: layer.component, justify: 'center', align: 'center',
      y: height * ((index + 0.5) / scene.layers.length - 0.5),
      props: { text: layer.text ?? '' },
    };
  });

  const stage = {
    version: 1, width, height, components: { headline },
    scenes: [{ id: scene.id, start: 'load', duration: null, layers }],
  };
  const work = await mkdtemp(join(dirname(resolve(publicDir)), '.stage-overlay-'));
  try {
    const json = join(work, 'stage.json');
    const html = join(work, 'stage.html');
    await writeFile(json, JSON.stringify(stage), { mode: 0o600 });
    await run(process.execPath, [compiler, 'build', json, html], { timeout: 30_000 });
    if (!(await readFile(html, 'utf8')).startsWith('<!doctype html>')) {
      throw new Error('Stage Engine did not produce an HTML export');
    }
    const target = join(publicDir, localId + '.html');
    await rename(html, target);
    process.stdout.write(target + '\n');
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

try {
  await publish(process.argv.slice(2));
} catch (error) {
  // Child errors can include arguments and output. Report a fixed diagnostic.
  console.error(error.code !== undefined ? 'Stage publication failed' : error.message);
  process.exitCode = 1;
}
