import type { Component, InjectionKey } from 'vue';

/** A host can supply a trusted local preview without loading package code. */
export const pluginPreviewKey: InjectionKey<Component> = Symbol('plugin-preview');

export const pluginWorkspaceKey: InjectionKey<(pluginId: string, pageId: string) => Component | undefined> = Symbol('plugin-workspace');
export const automationPreviewKey: InjectionKey<{ component: Component; title: string }> = Symbol('automation-preview');
