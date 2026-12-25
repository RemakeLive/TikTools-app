/** The manifest requests a mode; it never grants permission to use it. */
export type PluginRenderMode = 'iframe' | 'integrated';

/** Exact identity of the package, including the approved immutable artifact. */
export interface PluginRenderIdentity {
  publisherId: string;
  pluginId: string;
  version: string;
  artifactId: string;
}

export interface PluginRenderModeInput {
  requested?: PluginRenderMode;
  /** The host already checked that the isolated entry can be used. */
  iframeAvailable: boolean;
  /** The host already registered a compatible, verified mount for this exact artifact. */
  integratedAvailable?: boolean;
  /** Trusted verification result from the host, not identity declared by the manifest. */
  verifiedPackage?: PluginRenderIdentity;
  /** Trusted, explicit approval record; this is never created by the resolver. */
  approval?: PluginRenderIdentity;
}

export interface PluginRenderModeDecision {
  requested: PluginRenderMode;
  active: PluginRenderMode | 'unavailable';
  reason: 'requested-iframe' | 'approved' | 'verification-required' | 'approval-required'
    | 'iframe-unavailable' | 'integrated-unavailable';
}

const identityFields = ['publisherId', 'pluginId', 'version', 'artifactId'] as const;

function hasIdentity(identity: PluginRenderIdentity | undefined): identity is PluginRenderIdentity {
  return identity != null && identityFields.every(field => (
    typeof identity[field] === 'string' && identity[field].trim().length > 0
  ));
}

/** Select a web UI mode only. Legacy/declarative UI is a separate route. */
export function resolvePluginRenderMode(input: PluginRenderModeInput): PluginRenderModeDecision {
  const { iframeAvailable, integratedAvailable, verifiedPackage, approval } = input;
  const requested = input.requested === 'integrated' ? 'integrated' : 'iframe';
  const fallback = iframeAvailable === true ? 'iframe' : 'unavailable';

  if (requested === 'iframe') {
    return { requested, active: fallback, reason: fallback === 'iframe' ? 'requested-iframe' : 'iframe-unavailable' };
  }
  if (!hasIdentity(verifiedPackage)) {
    return { requested, active: fallback, reason: 'verification-required' };
  }
  if (!hasIdentity(approval) || !identityFields.every(field => approval[field] === verifiedPackage[field])) {
    return { requested, active: fallback, reason: 'approval-required' };
  }
  if (integratedAvailable !== true) {
    return { requested, active: fallback, reason: 'integrated-unavailable' };
  }
  return { requested, active: 'integrated', reason: 'approved' };
}
