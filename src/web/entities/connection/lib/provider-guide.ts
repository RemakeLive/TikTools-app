import type { Component, InjectionKey } from 'vue';

/** A host without package management can point to its own platform guide. */
export const providerGuideKey: InjectionKey<Component> = Symbol('provider-guide');
