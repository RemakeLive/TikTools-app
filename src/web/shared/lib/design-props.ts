import { getCurrentInstance, onBeforeUpdate, shallowReactive, shallowRef, type ComponentInternalInstance } from 'vue';

// A local shell can export NODE_ENV=development even when Vite builds in production mode.
export const designEnabled = import.meta.env.DEV && import.meta.env.MODE !== 'production';

export type DesignValue = string | boolean;
export interface DesignField {
  name: string;
  kind: 'text' | 'switch' | readonly string[];
  original: () => DesignValue;
  preview: (value?: DesignValue) => void;
}

type Controls<P> = {
  [K in keyof P]?: NonNullable<P[K]> extends boolean ? 'switch'
    : NonNullable<P[K]> extends string ? (string extends P[K] ? 'text' : readonly NonNullable<P[K]>[])
    : never;
};

const fields = new WeakMap<ComponentInternalInstance, DesignField[]>();

export function designFields(owner: ComponentInternalInstance): DesignField[] {
  return fields.get(owner) ?? [];
}

// Called only in DEV. Each component opts in at the presentation boundary.
// The original props remain live, including parent updates during a preview.
export function useDesignProps<P extends object>(
  props: P,
  controls: Controls<P>,
  visible?: (name: string) => boolean,
): P {
  const owner = getCurrentInstance();
  if (!owner) return props;
  const visual: P = Object.create(props);
  const editable: DesignField[] = [];
  for (const key in controls) {
    const kind = controls[key];
    if (!kind) continue;
    const override = shallowRef<DesignValue>();
    Object.defineProperty(visual, key, { get: () => override.value ?? props[key] });
    editable.push({
      name: key,
      kind,
      original() {
        const value = props[key];
        if (typeof value === 'boolean' || typeof value === 'string') return value;
        return kind === 'switch' ? false : kind === 'text' ? '' : kind[0] ?? '';
      },
      preview(value) {
        override.value = value;
      },
    });
  }
  if (visible) {
    // Slots change on parent renders. Keep references held by the selection and undo history stable.
    const available = shallowReactive(editable.filter(field => visible(field.name)));
    onBeforeUpdate(() => {
      const next = editable.filter(field => visible(field.name));
      if (next.length !== available.length || next.some((field, i) => field !== available[i])) {
        available.splice(0, available.length, ...next);
      }
    });
    fields.set(owner, available);
  } else {
    fields.set(owner, editable);
  }
  return visual;
}

export const buttonAppearance = {
  variant: ['default', 'primary', 'ghost', 'danger'],
  size: ['sm', 'md'],
} as const;
