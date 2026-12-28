import { computed, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { ControlCallError, errorMessage } from '@/shared/api/control-client.ts';
import { downloadTextFile } from '@/shared/lib/download-file.ts';
import { slugProfileId, type RuleProfile } from '@/entities/rule-template/lib/rule-profiles.ts';
import type { AppliedRuleTemplate } from '@/entities/rule-template/lib/rule-templates.ts';
import { emptyProfiles } from './hosted-rules.ts';
import type { HostedAutomation } from './hosted-automation.ts';
import { allPacks, exportableProfile, type ProfileChange } from './profile-changes.ts';
import type { WebAppCopy } from './copy.ts';

export type HostedProfiles = ReturnType<typeof useHostedProfiles>['controls'];

export function useHostedProfiles(current: () => HostedAutomation | undefined, refresh: () => Promise<void>, copy: () => WebAppCopy) {
  const { t } = useI18n();
  const catalog = shallowRef(emptyProfiles());
  const profileError = ref<string | null>(null);
  const profileLoading = ref(false);
  const sync = () => { catalog.value = current()?.rules.profiles ?? emptyProfiles(); };

  async function submit(change: ProfileChange) {
    const session = current();
    if (!session || profileLoading.value) return;
    profileLoading.value = true;
    profileError.value = null;
    try {
      await session.changeProfile(change);
      if (current() === session) await refresh();
    } catch (failure) {
      if (current() === session) {
        profileError.value = failure instanceof ControlCallError && failure.code === 'invalid_params'
          ? copy().profileUnsupported : errorMessage(failure);
      }
    } finally {
      if (current() === session) profileLoading.value = false;
    }
  }

  const find = (id: string) => {
    const data = current()?.rules;
    return data && allPacks(data).find(pack => pack.id === id);
  };
  const title = (name: string) => Array.from(name.trim()).slice(0, 80).join('');
  const controls = {
    profilePacks: computed(() => catalog.value.packs),
    activeProfileId: computed(() => catalog.value.activeId),
    profileError, profileLoading,
    createProfile: (name: string) => submit({
      operation: 'create-profile', name: title(name), description: '', id: slugProfileId(name) ?? crypto.randomUUID(),
    }),
    switchProfile: (id: string) => submit({ operation: 'switch-profile', id }),
    deleteProfile: (id: string) => submit({ operation: 'delete-profile', id }),
    renameProfile: (id: string, name: string) => submit({ operation: 'rename-profile', id, name: title(name) }),
    duplicateProfile: (id: string) => {
      const name = find(id)?.name || t('automations.profile.default');
      return submit({ operation: 'duplicate-profile', id, name: title(t('automations.profile.copyName', { name })) });
    },
    applyProfile: ({ id, name, description }: RuleProfile, entries: AppliedRuleTemplate[]) =>
      submit({ operation: 'import-profile', profile: { id, name, description }, entries }),
    async exportProfile(id: string) {
      const data = current()?.rules;
      const pack = find(id);
      if (!data || !pack) return;
      const file = exportableProfile(data, pack, t('automations.profile.default'));
      if (!file) {
        profileError.value = copy().profileExportNeedsActions;
        return;
      }
      profileError.value = null;
      downloadTextFile((slugProfileId(pack.name) ?? 'profile') + '.tikprofile.json', file);
    },
  };
  return {
    controls, sync,
    clear() {
      catalog.value = emptyProfiles();
      profileError.value = null;
      profileLoading.value = false;
    },
  };
}
