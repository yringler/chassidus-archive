<!--
  A chrome string in both interface languages; the shared CSS shows the one matching
  html[data-ui]. Usage: <T en="Queue" he="תור" />
-->
<script lang="ts">
  let { en, he }: { en: string; he: string } = $props();
</script>

<span class="ui-en">{en}</span><span class="ui-he" lang="he">{he}</span>
