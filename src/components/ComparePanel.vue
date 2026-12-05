<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { compareRuns } from '../domain/compare'
import type { Verdict } from '../domain/compare'
import type { Segment, Snapshot } from '../core/types'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace } from '../store'

const app = useWorkspace()
const signedRuns = computed(() => app.state.runs.filter(run => app.state.handoffs.some(handoff => handoff.runId === run.id)))
const aId = ref('')
const bId = ref('')
watch(signedRuns, runs => {
  if (!runs.some(run => run.id === aId.value)) aId.value = runs[0]?.id ?? ''
  if (!runs.some(run => run.id === bId.value)) bId.value = runs.find(run => run.id !== aId.value)?.id ?? ''
}, { immediate: true })
const sheetA = computed(() => signedRuns.value.find(run => run.id === aId.value))
const sheetB = computed(() => signedRuns.value.find(run => run.id === bId.value))
const comparison = computed(() => compareRuns(sheetA.value, sheetB.value))

const format = (value: number) => value.toFixed(1)
function cell(segment: Segment | undefined) {
  return segment ? `${format(segment.liters)} L（${format(segment.low)}–${format(segment.high)}）` : '—'
}
const verdictText: Record<Verdict, string> = {
  'a-less': '甲单这段过水少',
  'b-less': '乙单这段过水少',
  pending: '待定',
  'a-only': '乙单缺此段底稿',
  'b-only': '甲单缺此段底稿',
}
const verdictTone: Record<Verdict, 'good' | 'warn' | 'neutral'> = {
  'a-less': 'good',
  'b-less': 'good',
  pending: 'warn',
  'a-only': 'neutral',
  'b-only': 'neutral',
}
function runLabel(run: Snapshot) {
  return `${run.scenario} · ${rowTime(run.at)}`
}
</script>

<template>
  <section class="panel compare" data-testid="compare">
    <div class="actions"><h2>已签演算对照</h2><StatusPill :tone="comparison.comparable ? 'good' : 'neutral'">可比区段 {{ comparison.comparable }} 段</StatusPill></div>
    <p>只对照两份已签演算都累计过的同一对相邻时点；单方缺读的区段留空，不按总量判定哪块堰板省水。旧单按原演算快照认领，不用今天的水位补；重试补算的重复区段只计一次，误差范围分不开就写待定。</p>
    <template v-if="signedRuns.length >= 2">
      <div class="form-grid compact compare-picker">
        <label class="field"><span>甲单</span><select v-model="aId">
          <option v-for="run in signedRuns" :key="run.id" :value="run.id">{{ runLabel(run) }}</option>
        </select></label>
        <label class="field"><span>乙单</span><select v-model="bId">
          <option v-for="run in signedRuns" :key="run.id" :value="run.id">{{ runLabel(run) }}</option>
        </select></label>
      </div>
      <p v-if="aId === bId" class="feedback" role="alert">请选择两份不同的已签演算。</p>
      <template v-else>
        <p class="compare-tally">有凭据区段先讲：甲单较少 {{ comparison.aLess }} 段 · 乙单较少 {{ comparison.bLess }} 段 · 待定 {{ comparison.pending }} 段；单方区段 {{ comparison.oneSided }} 段留空。</p>
        <div class="table-scroll">
          <table>
            <thead><tr><th>区段（分钟）</th><th>甲单过水量</th><th>乙单过水量</th><th>课堂结论</th></tr></thead>
            <tbody>
              <tr v-for="row in comparison.rows" :key="row.start + '-' + row.end">
                <td>{{ row.start }}–{{ row.end }}</td>
                <td>{{ cell(row.a) }}</td>
                <td>{{ cell(row.b) }}</td>
                <td><StatusPill :tone="verdictTone[row.verdict]">{{ verdictText[row.verdict] }}</StatusPill></td>
              </tr>
              <tr v-if="!comparison.rows.length"><td colspan="4">两份演算都没有已累计的区段。</td></tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>
    <p v-else>签发两份演算后才能对照。请先到<RouterLink class="app-link" to="/handoff">{{ meta.modules[3] }}</RouterLink>签发交接凭证。</p>
  </section>
</template>
