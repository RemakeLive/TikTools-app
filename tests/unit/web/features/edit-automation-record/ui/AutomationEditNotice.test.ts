import { appNotificationItems } from '@/app/model/app-notifications.ts';
import { expect, it, vi } from 'vitest';
import type { AutomationEdit } from '@/features/edit-automation-record/model/automation-editor.ts';
import { automationEdit } from '@tests/unit/support/automation.ts';
import { i18n } from '@/shared/i18n/i18n.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import AutomationEditNotice from '@/features/edit-automation-record/ui/AutomationEditNotice.vue';

const t = (key: string) => i18n.global.t(key);
const edit = (autoResolved: boolean): AutomationEdit => automationEdit({ autoResolved });

it('stays collapsed when there is nothing to report', () => {
  const wrapper = mountWithPlugins(AutomationEditNotice, {
    props: { edit: edit(false), hostChanged: false, memory: false },
  });
  expect(wrapper.find('.automation-edit-notice').exists()).toBe(false);
  expect(wrapper.text()).not.toContain(t('jsonView.reviewTable.docs'));
});

it('shows the waiting status as a floating notification', () => {
  const wrapper = mountWithPlugins(AutomationEditNotice, {
    props: { edit: { ...edit(false), busy: true }, hostChanged: false, memory: false },
  });
  expect(wrapper.text()).toContain(t('automations.conflict.waiting'));
  expect(wrapper.find('.base-notification').exists()).toBe(true);
});

it('keeps the rebase notification across navigation for five seconds', () => {
  vi.useFakeTimers();
  try {
    const wrapper = mountWithPlugins(AutomationEditNotice, {
      props: { edit: edit(true), hostChanged: false, memory: false },
    });
    wrapper.unmount();
    const message = t('automations.conflict.autoResolved');
    vi.advanceTimersByTime(4999);
    expect(appNotificationItems.value.some(item => item.message === message)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(appNotificationItems.value.some(item => item.message === message)).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});
