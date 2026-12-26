// Read a typed native CLI record and scope it to the selected publication.
export async function readOverlayStage(recordId, localId) {
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(recordId ?? '') || !/^[A-Za-z0-9_-]{1,64}$/.test(localId ?? '')) {
    throw new Error('Select a valid Cloud ID and existing local ID');
  }
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 4 * 1024 * 1024) throw new Error('Input is too large');
  }
  let record;
  try {
    record = JSON.parse(input);
  } catch {
    throw new Error('Expected one JSON record from the native Cloud CLI');
  }
  const document = record?.document;
  if (record?.id !== recordId || document?.schema !== 'overlay/v1' || document.local_id !== localId) {
    throw new Error('Cloud record or native document ID does not match the selected publication');
  }
  const { width, height, scenes, version } = document.stage ?? {};
  const layers = scenes?.[0]?.layers;
  if (version !== 1 || !Array.isArray(scenes) || scenes.length !== 1
    || !Array.isArray(layers) || layers.length === 0 || layers.length > 32) {
    throw new Error('This adapter requires one scene with 1–32 layers');
  }
  const [scene] = scenes;
  if (layers.some(layer => layer?.component !== 'headline' || layer.asset_sha256 !== undefined
    || (layer.text !== undefined && (typeof layer.text !== 'string' || [...layer.text].length > 512)))) {
    throw new Error('Only reviewed headline components without asset references are supported');
  }
  return { width, height, scene };
}
