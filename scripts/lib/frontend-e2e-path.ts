import { fileURLToPath } from 'node:url';

/** This path is ignored by Git and must never alias the production dist/web. */
export const frontendE2eOutput = fileURLToPath(new URL('../../playwright/.cache/e2e-web', import.meta.url));
