import { ref } from 'vue';

export type SchemaDraftErrors = Readonly<Record<string, string>>;

/** Invalid JSON lives in the field while the bound model keeps its last valid value. */
export function useSchemaDraft() {
  const draftInvalid = ref(false);
  const formRevision = ref(0);

  function setDraftErrors(errors: SchemaDraftErrors): void {
    draftInvalid.value = Object.keys(errors).length > 0;
  }

  /** Remount even if the next record has identical values, e.g. on discard. */
  function resetDraft(): void {
    draftInvalid.value = false;
    formRevision.value++;
  }

  return { draftInvalid, formRevision, setDraftErrors, resetDraft };
}
