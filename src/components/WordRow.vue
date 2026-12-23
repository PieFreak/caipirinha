<script setup>
import { computed } from 'vue';
import { getItem, scoreOf, shade } from '../store.js';
import { shownEn } from '../lib/text.js';
import Icon from './Icon.vue';
import SpeakButton from './SpeakButton.vue';

// One word in a list: how well it is known as a color from red to green (gray
// before its first answer) and, beside it, the same as a number.
// While words are being picked (the library), the whole row is a tick box instead of
// a link to the word.
const props = defineProps({
  id: { type: String, required: true },
  picking: { type: Boolean, default: false },
  picked: { type: Boolean, default: false },
});
defineEmits(['toggle']);
const item = computed(() => getItem(props.id));
const score = computed(() => scoreOf(props.id));
</script>

<template>
  <li v-if="item" class="word-row" :class="{ picked: picking && picked }" :style="{ '--shade': shade(score), '--tint': shade(score, 0.1) }">
    <button v-if="picking" type="button" class="word-pick" role="checkbox" :aria-checked="picked" @click="$emit('toggle', id)">
      <span class="box" aria-hidden="true"><Icon v-if="picked" name="check" :size="14" /></span>
      <span class="word-main">
        <span class="w-pt" lang="pt-BR">{{ item.pt }}<small v-if="item.g" class="gender">{{ item.g }}</small></span>
        <span class="w-en">{{ shownEn(item.en) }}</span>
      </span>
      <span class="pct" :class="{ none: score == null }">{{ score == null ? 'new' : Math.round(score * 100) + '%' }}</span>
    </button>
    <template v-else>
      <router-link :to="{ name: 'word', params: { id } }" class="word-main">
        <span class="w-pt" lang="pt-BR">{{ item.pt }}<small v-if="item.g" class="gender">{{ item.g }}</small></span>
        <span class="w-en">{{ shownEn(item.en) }}</span>
      </router-link>
      <span class="pct" :class="{ none: score == null }">{{ score == null ? 'new' : Math.round(score * 100) + '%' }}</span>
      <SpeakButton :text="item.pt" />
    </template>
  </li>
</template>
