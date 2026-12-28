import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { computed } from 'vue';
import PortableDocumentList from '@/features/cloud-account/ui/PortableDocumentList.vue';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import type { DocumentFiles, DocumentRow } from '@/web-app/document-files.ts';

enableAutoUnmount(afterEach);

function setup() {
  const rows: DocumentRow[] = [
    { id: 'stage-alerts-12', revision: 3, kind: 'overlay', bytes: 1900 },
    { id: 'preferences', revision: 4, kind: 'preferences', bytes: 112 },
    { id: 'stage-alerts-2', revision: 9, kind: 'overlay', bytes: 521 },
    { id: 'future-format', revision: 1 },
  ];
  const download = vi.fn(() => '{}');
  const files: DocumentFiles = {
    rows: computed(() => rows), fileLimit: 65536, download, review: () => 'invalid',
  };
  const title = (row: DocumentRow) => row.kind === 'overlay' ? 'Overlay' : row.id;
  const wrapper = mountWithPlugins(PortableDocumentList, { props: { rows, files, title } });
  return { wrapper, download };
}

it('filters by document type and localized name, and sorts IDs naturally without reading file contents', async () => {
  const { wrapper, download } = setup();
  const names = () => wrapper.findAll('li').map(row => row.text());
  await wrapper.get('select[aria-label="Type"]').setValue('overlay');
  expect(names()).toHaveLength(2);
  expect(names()[0]).toContain('stage-alerts-2');
  await wrapper.get('select[aria-label="Sort"]').setValue('size');
  expect(names()[0]).toContain('stage-alerts-12');
  const query = wrapper.get('input[type=search]');
  await query.setValue('OvERLay');
  expect(names()).toHaveLength(2);
  await query.setValue('-12');
  expect(names()).toHaveLength(1);
  await query.setValue('preferences');
  expect(names()).toHaveLength(0);
  expect(download).not.toHaveBeenCalled();
});

it('leaves unsupported formats read-only and reports a stale preview instead of showing cached contents', async () => {
  const { wrapper, download } = setup();
  const unknown = wrapper.findAll('li').find(row => row.text().includes('future-format'));
  expect(unknown?.find('button').exists()).toBe(false);
  download.mockImplementationOnce(() => { throw Error('Stale revision'); });
  await wrapper.get('button.rm-catalog-row__open').trigger('click');
  expect(wrapper.emitted('conflict')).toHaveLength(1);
});
