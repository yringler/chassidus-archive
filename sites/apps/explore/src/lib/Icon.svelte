<!-- One of the shell's inline icons (lib/icons.ts). Decorative: label the button, not the icon. -->
<script lang="ts">
  import { ICON, type IconName } from './icons';
  let { name, flip = false }: { name: IconName; flip?: boolean } = $props();
</script>

<i class="xp-icon" class:flip>{@html ICON[name]}</i>

<style>
  .xp-icon {
    display: inline-flex;
    font-style: normal;
    line-height: 0;
  }
  .xp-icon :global(svg) {
    width: 1.25em;
    height: 1.25em;
    fill: none;
  }
  .flip {
    scale: -1 1;
  }
</style>
