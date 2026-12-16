import { translator } from '@/shared/i18n/test-message.ts';
import { describe, expect, it } from 'vitest';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import AppStatusBar from '../../../../../../src/web/widgets/app-status-bar/ui/AppStatusBar.vue';
import { defined } from '../../../../../shared/index.ts';

const t = translator();

type AllProps = InstanceType<typeof AppStatusBar>['$props'];
type StatusBarProps = Pick<AllProps, 'status'> & Partial<Omit<AllProps, 'status'>>;

function mountStatusBar(props: StatusBarProps) {
  return mountWithPlugins(AppStatusBar, { props: { creator: '', ...props } });
}

describe('AppStatusBar', () => {
  it('shows the channel name and a connected icon with the native controls', async () => {
    const wrapper = mountStatusBar({ status: 'connected', creator: '@luna' });
    const item = wrapper.get('[data-connection-state="connected"]');
    expect(item.text()).toContain('@luna');
    expect(item.text()).not.toContain(t('connection.status.connected'));
    expect(item.attributes('aria-label')).toContain(t('connection.status.connected'));
    const disconnect = wrapper.findAll('button').find(button => button.text() === t('connection.disconnect'));
    await defined(disconnect).trigger('click');
    expect(wrapper.emitted('disconnect')).toHaveLength(1);
  });

  it('keeps disconnect available when the native package disappears mid-session', async () => {
    const wrapper = mountStatusBar({ status: 'connected', creator: '@luna', nativeAvailable: false });
    const disconnect = wrapper.findAll('button').find(button => button.text() === t('connection.disconnect'));
    await defined(disconnect).trigger('click');
    expect(wrapper.emitted('disconnect')).toHaveLength(1);
    await wrapper.setProps({ status: 'disconnected' });
    expect(wrapper.findAll('button')).toHaveLength(0);
  });

  it('offers connect while offline and shows the platform name', async () => {
    const wrapper = mountStatusBar({ status: 'disconnected', creator: '@luna' });
    expect(wrapper.text()).not.toContain('@luna');
    expect(wrapper.get('[data-connection-state="disconnected"]').text()).toContain(t('connections.live.title'));
    const connect = wrapper.findAll('button').find(button => button.text() === t('connection.connect'));
    await defined(connect).trigger('click');
    expect(wrapper.emitted('connect')).toHaveLength(1);
  });

  it('reports retry progress in the icon label and allows cancellation while busy', async () => {
    const wrapper = mountStatusBar({ status: 'retrying', reconnectAttempt: 2, maxReconnectAttempts: 5 });
    expect(wrapper.get('[data-connection-state="retrying"]').attributes('aria-label')).toContain('Reconnecting 2/5…');
    const cancel = defined(wrapper.findAll('button').find(button => button.text() === t('common.cancel')));
    expect(cancel.attributes('disabled')).toBeUndefined();
    await cancel.trigger('click');
    expect(wrapper.emitted('disconnect')).toHaveLength(1);
  });

  it('turns an error into a reconnect action', async () => {
    const wrapper = mountStatusBar({ status: 'error' });
    const reconnect = defined(wrapper.findAll('button').find(button => button.text() === t('connection.reconnect')));
    await reconnect.trigger('click');
    expect(wrapper.emitted('reconnect')).toHaveLength(1);
  });

  it('keeps the session visible while leaving its controls to the Connections page', () => {
    const wrapper = mountStatusBar({ status: 'connected', creator: '@luna', hideControls: true });
    expect(wrapper.get('[data-connection-state="connected"]').text()).toContain('@luna');
    expect(wrapper.findAll('button')).toHaveLength(1);
  });
});
