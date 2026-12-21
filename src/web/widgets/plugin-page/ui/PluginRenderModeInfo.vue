<script setup lang="ts">
import { computed } from 'vue';

type Mode = 'iframe' | 'integrated';
type Reason =
  | 'requested-iframe'
  | 'local-fixture'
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
    fallback: 'Using the isolated view:',
    modes: { iframe: 'Isolated (iframe)', integrated: 'Integrated', unavailable: 'Unavailable' },
    reasons: {
      'requested-iframe': 'This plugin uses the isolated view.',
      'local-fixture': 'This local preview uses a sample bundled with the app.',
      approved: 'This exact package was approved for integrated rendering.',
      'verification-required': 'This version is not verified for integrated mode.',
      'approval-required': 'This version has not been approved for integrated rendering.',
      'iframe-unavailable': 'The isolated view is not available here.',
      'integrated-unavailable': 'The integrated view is not available in this host.',
    },
  },
  es: {
    title: 'Renderizado del plugin',
    requested: 'Modo solicitado',
    active: 'Modo activo',
    reason: 'Motivo',
    fallback: 'Se usa la vista aislada:',
    modes: { iframe: 'Aislado (iframe)', integrated: 'Integrado', unavailable: 'No disponible' },
    reasons: {
      'requested-iframe': 'Este plugin usa la vista aislada.',
      'local-fixture': 'Esta vista previa local usa un ejemplo incluido en la aplicación.',
      approved: 'Se aprobó este paquete exacto para el modo integrado.',
      'verification-required': 'Esta versión no está verificada para el modo integrado.',
      'approval-required': 'Esta versión aún no está aprobada para el modo integrado.',
      'iframe-unavailable': 'La vista aislada no está disponible aquí.',
      'integrated-unavailable': 'La vista integrada no está disponible en esta aplicación.',
    },
  },
} as const;

const language = computed(() => (props.locale?.toLowerCase().split('-')[0] === 'es' ? 'es' : 'en'));
const copy = computed(() => messages[language.value]);
const usingFallback = computed(() => props.result.requested === 'integrated'
  && props.result.active === 'iframe');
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
      <dd>
        <span v-if="usingFallback" role="status">
          {{ copy.fallback }} {{ copy.reasons[result.reason] }}
        </span>
        <span v-else>{{ copy.reasons[result.reason] }}</span>
      </dd>
    </dl>
  </section>
</template>
