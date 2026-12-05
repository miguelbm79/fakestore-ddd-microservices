<script setup lang="ts">
import StatusPanel from '@/components/StatusPanel.vue';
</script>

<template>
  <StatusPanel :level="1" :title="$t('notFound.title')" :body="$t('notFound.body')">
    <RouterLink :to="{ name: 'catalog' }" class="btn-primary">{{
      $t('notFound.action')
    }}</RouterLink>
  </StatusPanel>
</template>
