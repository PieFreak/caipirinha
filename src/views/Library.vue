<script setup>
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { state, getItem, librarySize, pickedIds, scoreOf, togglePicked, pickAll, clearPicked } from '../store.js';
import { clean, stripAccents } from '../lib/text.js';
import Chips from '../components/Chips.vue';
import Icon from '../components/Icon.vue';
import WordRow from '../components/WordRow.vue';
import Toucan from '../components/art/Toucan.vue';

const SORTS = [
  { id: 'recent', title: 'Newest' },
  { id: 'weak', title: 'Weakest' },
  { id: 'old', title: 'Longest ago' },
  { id: 'az', title: 'A–Z' },
];
const sort = ref('recent');
const search = ref('');
const plain = (text) => stripAccents(clean(text));

const ids = computed(() => {
  const words = state.words;
  const wanted = plain(search.value);
  let list = Object.keys(words).filter(getItem);
  if (wanted) list = list.filter((id) => plain(getItem(id).pt).includes(wanted) || plain(getItem(id).en).includes(wanted));
  // Weakest: by how well a word is known today, the number its row shows (after fading).
  // A word never practised has no score: it comes last.
  const weakness = (id) => scoreOf(id) ?? 2;
  const by = {
    recent: (a, b) => words[b].added - words[a].added,
    weak: (a, b) => weakness(a) - weakness(b) || words[b].bad - words[a].bad,
    old: (a, b) => (words[a].last || words[a].added) - (words[b].last || words[b].added),
    az: (a, b) => getItem(a).pt.localeCompare(getItem(b).pt, 'pt'),
  };
  return list.sort(by[sort.value]);
});

// A long library is shown a part at a time, so the list stays quick.
const shown = ref(150);
const visible = computed(() => ids.value.slice(0, shown.value));

// Picking words to practise just those: while it is on, a tap on a word ticks it. The
// ticks are kept (store.js), so the same words can be practised again, or changed.
const route = useRoute();
const router = useRouter();
const picking = ref(route.query.pick === '1');
const picked = computed(() => new Set(pickedIds.value));
const count = computed(() => picked.value.size);
const counted = computed(() => `${count.value} ${count.value === 1 ? 'word' : 'words'} picked`);
// With a search typed, every word that matches can be ticked at once (while one of them is not).
const matching = computed(() => (search.value.trim() && ids.value.length > 1 && ids.value.some((id) => !picked.value.has(id)) ? ids.value : []));
const practise = () => router.push({ name: 'set', params: { id: 'lib:picked' } });
</script>

<template>
  <header class="top">
    <div>
      <h1>Library</h1>
      <p class="sub">{{ librarySize }} {{ librarySize === 1 ? 'word' : 'words' }}</p>
    </div>
    <div class="top-actions">
      <router-link to="/add" class="btn small"><Icon name="plus" :size="18" /> Add a word</router-link>
      <router-link to="/settings" class="icon-btn" aria-label="Settings"><Icon name="settings" /></router-link>
    </div>
  </header>

  <div v-if="!librarySize" class="cheer">
    <Toucan />
    <p class="bubble"><b lang="pt-BR">Bora aprender!</b><span>Let's learn!</span></p>
  </div>
  <p v-if="!librarySize" class="empty">
    Nothing here yet. A word joins your library when you first practise it, when you mark it as known,
    and when you add your own.
  </p>

  <template v-else>
    <input v-model="search" class="field" type="search" placeholder="Search" aria-label="Search your library"
      autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false">
    <Chips v-model="sort" :options="SORTS" label="Order" />

    <div class="pick-line">
      <template v-if="picking">
        <p class="hint">Tap the words you want to practise.</p>
        <button v-if="matching.length" type="button" class="link" @click="pickAll(matching)">
          Pick all {{ matching.length }} that match
        </button>
      </template>
      <template v-else-if="count">
        <p class="pick-count">{{ counted }}</p>
        <button type="button" class="btn primary small" @click="practise">Practise them</button>
        <button type="button" class="btn small" @click="picking = true">Change</button>
      </template>
      <button v-else type="button" class="btn small" @click="picking = true">Pick words to practise</button>
    </div>

    <p class="legend" aria-hidden="true">
      <span class="swatch" style="--shade: var(--unknown)"></span> not practised
      <span class="ramp"></span> from weak to well known
    </p>

    <ul class="list">
      <WordRow v-for="id in visible" :id="id" :key="id" :picking="picking" :picked="picked.has(id)" @toggle="togglePicked" />
    </ul>
    <p v-if="!ids.length" class="empty">No word matches.</p>
    <button v-if="ids.length > visible.length" type="button" class="btn wide" @click="shown += 150">
      Show more ({{ ids.length - visible.length }} left)
    </button>

    <!-- While picking, the count and what to do with it stay in sight above the tab bar. -->
    <div v-if="picking" class="pick-bar" role="group" aria-label="Words picked">
      <p class="pick-count" role="status">{{ count }} picked</p>
      <button type="button" class="link" :disabled="!count" @click="clearPicked">Clear</button>
      <button type="button" class="btn small" @click="picking = false">Done</button>
      <button type="button" class="btn primary small" :disabled="!count" @click="practise">Practise</button>
    </div>
  </template>
</template>
