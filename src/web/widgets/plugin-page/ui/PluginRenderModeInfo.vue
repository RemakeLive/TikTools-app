<script setup lang="ts">
import { computed } from 'vue';

type Mode = 'iframe' | 'integrated';
type Reason =
  | 'requested-iframe'
  | 'approved'
  | 'verification-required'
  | 'approval-required'
  | 'iframe-unavailable'
  | 'integrated-unavailable';

const props = defineProps<{
  result: {
    requested: Mode;
    active: Mode | 'unavailable';
    reason: Reason;
  };
  locale?: string;
}>();

const messages = {
  en: {
    title: 'Plugin rendering',
    requested: 'Requested mode',
    active: 'Active mode',
    reason: 'Reason',
    modes: { iframe: 'Isolated (iframe)', integrated: 'Integrated', unavailable: 'Unavailable' },
    reasons: {
      'requested-iframe': 'This plugin uses the isolated view.',
      approved: 'This exact package was approved for integrated rendering.',
      'verification-required': 'The package or publisher could not be verified.',
      'approval-required': 'This version has not been approved for integrated rendering.',
      'iframe-unavailable': 'This package does not provide an isolated view.',
      'integrated-unavailable': 'The integrated view is not available in this host.',
    },
  },
  es: {
    title: 'Renderizado del plugin',
    requested: 'Modo solicitado',
    active: 'Modo activo',
    reason: 'Motivo',
    modes: { iframe: 'Aislado (iframe)', integrated: 'Integrado', unavailable: 'No disponible' },
    reasons: {
      'requested-iframe': 'Este plugin usa la vista aislada.',
      approved: 'Se aprobó este paquete exacto para el modo integrado.',
      'verification-required': 'No se pudo verificar el paquete o quién lo publicó.',
      'approval-required': 'Esta versión aún no está aprobada para el modo integrado.',
      'iframe-unavailable': 'Este paquete no incluye una vista aislada.',
      'integrated-unavailable': 'La vista integrada no está disponible en esta aplicación.',
    },
  },
} as const;

const language = computed(() => (props.locale?.toLowerCase().split('-')[0] === 'es' ? 'es' : 'en'));
const copy = computed(() => messages[language.value]);
</script>

<template>
  <section
    :aria-label="copy.title"
    :lang="language"
    aria-live="polite"
  >
    <dl>
      <dt>{{ copy.requested }}</dt>
      <dd>{{ copy.modes[result.requested] }}</dd>
      <dt>{{ copy.active }}</dt>
      <dd>{{ copy.modes[result.active] }}</dd>
      <dt>{{ copy.reason }}</dt>
      <dd>{{ copy.reasons[result.reason] }}</dd>
    </dl>
  </section>
</template>
