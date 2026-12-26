import type { Component, InjectionKey } from 'vue';

/** A host can supply a trusted local preview without loading package code. */
export const pluginPreviewKey: InjectionKey<Component> = Symbol('plugin-preview');

/** Optional shortcut for a session-local editor provided by the host. */
export const previewShortcutKey: InjectionKey<() => { id: string; title: string; to: string; open(): void } | undefined> = Symbol('preview-shortcut');
