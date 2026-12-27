import type { Component, InjectionKey } from 'vue';

/** Optional controls supplied by the host at the end of the application menu. */
export const menuAccessoryKey: InjectionKey<Component> = Symbol('menu-accessory');
