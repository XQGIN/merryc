<script lang="ts">
  import { onMount } from "svelte";
  import { mountAurora } from "../../src/motion-runtime";
  import type { AuroraInstance, AuroraOptions } from "../../src/AuroraChristmasTreeEngine.js";

  export let options: AuroraOptions = {};
  let host: HTMLDivElement;
  let app: AuroraInstance | undefined;

  onMount(() => {
    app = mountAurora(host, options);
    return () => app?.destroy();
  });

  $: app?.update(options);
</script>

<div bind:this={host} style="width:100%;min-width:0"></div>
