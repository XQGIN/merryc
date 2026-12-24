<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from "vue";
import { mountAurora } from "../../src/motion-runtime";
import type { AuroraInstance, AuroraOptions } from "../../src/AuroraChristmasTreeEngine.js";

const props = defineProps<{ options?: AuroraOptions }>();
const host = ref<HTMLElement | null>(null);
let app: AuroraInstance | undefined;
onMounted(() => { if (host.value) app = mountAurora(host.value, props.options); });
watch(() => props.options, value => app?.update(value), { deep: true });
onBeforeUnmount(() => app?.destroy());
</script>

<template><div ref="host" style="width:100%;min-width:0"></div></template>
