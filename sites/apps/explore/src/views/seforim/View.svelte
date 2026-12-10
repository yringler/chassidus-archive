<script lang="ts">
  import type { ViewProps } from '../../lib/view';
  import ViewStub from '../../lib/components/ViewStub.svelte';
  let { route }: ViewProps = $props();
</script>

<ViewStub {route} owner="X4" en="Seforim" he="ספרים" />
