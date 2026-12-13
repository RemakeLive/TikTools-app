import { createSSRApp, createStaticVNode, h, ref, type Component } from 'vue';
import { dark } from './context.ts';
import DemoFrame from './theme/components/DemoFrame.vue';
import TourFrame from './theme/components/TourFrame.vue';
import DocsHome from './theme/components/DocsHome.vue';
import ReleaseList from './theme/components/ReleaseList.vue';
import DocTabs from './theme/components/DocTabs.vue';
import DocCallout from './theme/components/DocCallout.vue';
import DocSteps from './theme/components/DocSteps.vue';
import DocRequirements from './theme/components/DocRequirements.vue';
import SiteLanguageSwitcher from './theme/components/SiteLanguageSwitcher.vue';
import InlineButtons from '../examples/buttons.vue';

const components: Record<string, Component> = {
  DemoFrame,
  TourFrame,
  DocsHome,
  ReleaseList,
  DocTabs,
  DocCallout,
  DocSteps,
  DocRequirements,
  SiteLanguageSwitcher,
  InlineButtons,
};
export interface Block {
  name: string;
  props: Record<string, string | boolean | number>;
  slots: Record<string, { html: string; count: number }>;
}
export function blockApp(block: Block, relativePath: string, lang: string, index: number) {
  const component = components[block.name];
  if (!component) throw new Error(`${relativePath}: unsupported ${block.name}`);
  const slots = Object.fromEntries(
    Object.entries(block.slots).map(([name, slot]) => [
      name,
      (scope?: { demoHref?: string }) =>
        createStaticVNode(
          slot.html.replace(':href="demoHref"', `href="${scope?.demoHref ?? '#playground'}"`),
          slot.count,
        ),
    ]),
  );
  const app = createSSRApp({ render: () => h(component, block.props, slots) });
  app.config.idPrefix = 'docs-' + index;
  app.provide('docs', { lang: ref(lang), page: ref({ relativePath }), isDark: dark });
  return app;
}
