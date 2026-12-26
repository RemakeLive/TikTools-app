import type { Component, InjectionKey } from 'vue';

/** A host can supply a trusted local preview without loading package code. */
export const pluginPreviewKey: InjectionKey<Component> = Symbol('plugin-preview');
