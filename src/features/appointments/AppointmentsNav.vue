<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <nav class="sub-nav" aria-label="Tus citas">
    <ul>
      <li><RouterLink :to="{ name: 'appointments' }">Próximas</RouterLink></li>
      <li><RouterLink :to="{ name: 'past-appointments' }">Pasadas</RouterLink></li>
      <li><RouterLink :to="{ name: 'waitlist' }">Lista de espera</RouterLink></li>
    </ul>
  </nav>
</template>
