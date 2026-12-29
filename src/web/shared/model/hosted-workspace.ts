import type { DiscoverLiveChannels } from '@/entities/live-room/api/live-rooms-api.ts';
import { inject, type ComputedRef, type InjectionKey, type Ref } from 'vue';
import type { PluginNavigationPage } from '@automation/plugins/declarative.ts';
import type { LivePlatform } from '@/web-app/api/discovery.ts';
import type { useKickAccess } from '@/web-app/kick-access.ts';
import type { HostedMembership } from '@/web-app/api/plan.ts';
import type { useWebActivity } from '@/web-app/activity.ts';
import type { WebAppCopy } from '@/web-app/copy.ts';
import type { DocumentFiles } from '@/web-app/document-files.ts';
import type { HostedPlugins } from '@/web-app/plugins.ts';
import type { HostedProfiles } from '@/web-app/profile-controls.ts';
import type { WebThemePreference } from '@/web-app/theme.ts';

/** The authenticated host owns the session. Pages never receive a bearer or a native bridge. */
export interface HostedWorkspace {
  home: ComputedRef<string>;
  email: Ref<string>;
  profiles: HostedProfiles;
  platform: Ref<LivePlatform>;
  kick: ReturnType<typeof useKickAccess>;
  handle: Ref<string>;
  busy: Ref<boolean>;
  connected: Ref<boolean>;
  connect(): Promise<void>;
  disconnect(): void;
  status: Ref<string>;
  copy: ComputedRef<WebAppCopy>;
  rates: ReturnType<typeof useWebActivity>['rates'];
  conditionSamples: ReturnType<typeof useWebActivity>['samples'];
  neuralSpeech: ComputedRef<boolean>;
  plugins: HostedPlugins;
  pluginPages: ComputedRef<PluginNavigationPage[]>;
  discover: DiscoverLiveChannels;
  theme: Ref<WebThemePreference>;
  reducedMotion: Ref<boolean>;
  saving: Ref<boolean>;
  savePreferences(): Promise<void>;
  membership: HostedMembership;
  documents: DocumentFiles;
  signOut(): Promise<void>;
}

export const hostedWorkspaceKey: InjectionKey<HostedWorkspace> = Symbol('hosted-workspace');

export function useHostedWorkspace() {
  return inject(hostedWorkspaceKey, undefined);
}
