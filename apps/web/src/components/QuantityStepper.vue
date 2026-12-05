<script setup lang="ts">
import AppIcon from './AppIcon.vue';

/** − / quantity / + control. Emits the new value; the parent decides when to save it. */
const props = withDefaults(
  defineProps<{
    modelValue: number;
    min?: number;
    max?: number;
    disabled?: boolean;
    decreaseLabel: string;
    increaseLabel: string;
    label: string;
  }>(),
  { min: 1, max: 10, disabled: false },
);

const emit = defineEmits<{ 'update:modelValue': [value: number] }>();

function step(delta: number): void {
  const next = Math.min(props.max, Math.max(props.min, props.modelValue + delta));
  if (next !== props.modelValue) {
    emit('update:modelValue', next);
  }
}
</script>

<template>
  <div
    class="inline-flex items-center rounded-md border border-edge bg-surface"
    role="group"
    :aria-label="label"
  >
    <button
      type="button"
      class="grid h-10 w-10 place-items-center rounded-l-md hover:bg-sunken disabled:opacity-40"
      :aria-label="decreaseLabel"
      :disabled="disabled || modelValue <= min"
      @click="step(-1)"
    >
      <AppIcon name="minus" />
    </button>
    <output class="w-10 text-center font-semibold tabular-nums" aria-live="polite">{{
      modelValue
    }}</output>
    <button
      type="button"
      class="grid h-10 w-10 place-items-center rounded-r-md hover:bg-sunken disabled:opacity-40"
      :aria-label="increaseLabel"
      :disabled="disabled || modelValue >= max"
      @click="step(1)"
    >
      <AppIcon name="plus" />
    </button>
  </div>
</template>
