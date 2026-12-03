<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { dashboardService, mensagemDeErro } from '../services/api'
import { useUploadStore } from '../stores/uploadStore'
import { explicarLote } from '../dados/lote'
import BaseChart from '../components/BaseChart.vue'
import KpiCard from '../components/KpiCard.vue'
import StatusBadge from '../components/StatusBadge.vue'
import TestesEstatisticos from '../components/TestesEstatisticos.vue'

const moeda = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const numero = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }))
const dataHora = (t) => (t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—')
const SITUACAO = { PROCESSANDO: 'Processando', PROCESSADO: 'Processado', ERRO: 'Erro' }

const dash = reactive({
  lote: null,
  estatisticas: null,
  lotes: [],
  erro: '',
  carregando: false,
  async carregar(loteId) {
    this.carregando = true; this.erro = ''
    try {
      const resp = await dashboardService.obter(loteId)
      this.lote = resp.lote; this.estatisticas = resp.estatisticas
    } catch (e) {
      this.lote = null; this.estatisticas = null; this.erro = mensagemDeErro(e)
    } finally {
      this.carregando = false
    }
  },
  async carregarLotes() {
    try { this.lotes = await dashboardService.lotes() } catch { this.lotes = [] }
  },
})
const upload = useUploadStore()
const escolhido = ref(upload.lote?.id ?? '')
const d = computed(() => dash.estatisticas)
let relogio = null

const seg = computed(() => d.value?.porSegmento ?? [])
const niv = computed(() => d.value?.porNivel ?? [])
const con = computed(() => d.value?.porConsultor ?? [])
const ser = computed(() => d.value?.porServico ?? [])
const mes = computed(() => d.value?.porMes ?? [])
const top = computed(() => d.value?.topClientes ?? [])

const frasesTestes = computed(() => Object.values(d.value?.testes ?? {}).map((t) => t.interpretacao))
const insights = computed(() => (d.value?.insights ?? []).filter((f) => !frasesTestes.value.includes(f)))

const CORES_NIVEL = { claro: ['#194675', '#3f77c4', '#7fb0e8'], escuro: ['#8fbdf0', '#4f8bd6', '#2a5c94'] }

async function buscar() {
  await dash.carregar(escolhido.value || undefined)
  const esperando = dash.lote?.status === 'PROCESSANDO'
  if (esperando && !relogio) relogio = setInterval(buscar, 5000)
  if (!esperando && relogio) { clearInterval(relogio); relogio = null }
}

async function trocarLote() {
  if (relogio) { clearInterval(relogio); relogio = null }
  await buscar()
}

onMounted(async () => { await dash.carregarLotes(); await buscar() })
onBeforeUnmount(() => relogio && clearInterval(relogio))
</script>

<template>
  <section>
    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div class="min-w-0">
        <h1 class="mb-1 text-2xl font-bold text-ink-900 dark:text-mist-100">Gráficos da carteira</h1>
        <p v-if="dash.lote" class="flex flex-wrap items-center gap-2 text-sm text-ink-600 dark:text-mist-300">
          <span class="min-w-0 break-all">Lote {{ dash.lote.id }} · {{ dash.lote.arquivoNome }} · enviado em {{ dataHora(dash.lote.enviadoEm) }}</span>
          <StatusBadge :status="dash.lote.status" />
        </p>
      </div>
      <label v-if="dash.lotes.length" class="flex w-full flex-col gap-1 text-sm text-ink-600 sm:w-72 dark:text-mist-300">
        Planilha (lote)
        <select v-model="escolhido" class="w-full rounded border border-ink-200 bg-white px-3 py-2 text-ink-900 dark:border-night-700 dark:bg-night-900 dark:text-mist-100" @change="trocarLote">
          <option value="">Mais recente processado</option>
          <option v-for="l in dash.lotes" :key="l.id" :value="l.id">#{{ l.id }} · {{ l.arquivoNome }} · {{ SITUACAO[l.status] ?? l.status }}</option>
        </select>
      </label>
    </div>

    <p v-if="dash.erro" class="rounded border border-warn-500 bg-warn-500/10 p-3 text-sm text-ink-900 dark:bg-warn-500/15 dark:text-mist-100">{{ dash.erro }} <RouterLink :to="{ name: 'upload' }" class="font-semibold text-brand-800 underline dark:text-brand-300">Enviar planilha</RouterLink></p>
    <p v-else-if="dash.carregando && !d" class="text-sm text-ink-600 dark:text-mist-300">Carregando...</p>
    <p v-else-if="dash.lote?.status === 'ERRO'" class="rounded border border-erro-600 bg-erro-600/5 p-3 text-sm text-ink-900 dark:border-erro-400 dark:bg-erro-400/10 dark:text-mist-100" role="alert">{{ explicarLote(dash.lote) }} <RouterLink :to="{ name: 'upload' }" class="font-semibold text-brand-800 underline dark:text-brand-300">Enviar de novo</RouterLink></p>
    <p v-else-if="dash.lote && !d" class="rounded border border-brand-500/40 bg-brand-500/10 p-3 text-sm text-ink-900 dark:text-mist-100" role="status">A planilha está sendo processada. Esta tela atualiza sozinha.</p>

    <template v-if="d">
      <div class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <KpiCard titulo="Clientes" :valor="String(d.resumo.totalClientes)" />
        <KpiCard titulo="Faturamento total" :valor="moeda(d.resumo.faturamentoTotal)" />
        <KpiCard titulo="Média" :valor="moeda(d.resumo.media)" destaque />
        <KpiCard titulo="Mediana" :valor="moeda(d.resumo.mediana)" />
        <KpiCard titulo="Desvio padrão" :valor="moeda(d.resumo.desvioPadrao)" />
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <div class="min-w-0 rounded border border-ink-200 bg-white p-4 shadow-cartao dark:border-night-700 dark:bg-night-900">
          <h2 class="mb-2 font-semibold text-ink-900 dark:text-mist-100">Clientes por segmento</h2>
          <BaseChart tipo="bar" titulo="Clientes" :rotulos="seg.map((x) => x.segmento)" :valores="seg.map((x) => x.clientes)" />
        </div>
        <div class="min-w-0 rounded border border-ink-200 bg-white p-4 shadow-cartao dark:border-night-700 dark:bg-night-900">
          <h2 class="mb-2 font-semibold text-ink-900 dark:text-mist-100">Clientes por nível</h2>
          <BaseChart tipo="doughnut" :cores="CORES_NIVEL" :rotulos="niv.map((x) => 'Nível ' + x.nivel)" :valores="niv.map((x) => x.clientes)" />
        </div>
        <div class="min-w-0 rounded border border-ink-200 bg-white p-4 shadow-cartao dark:border-night-700 dark:bg-night-900">
          <h2 class="mb-2 font-semibold text-ink-900 dark:text-mist-100">Faturamento por consultor</h2>
          <BaseChart tipo="bar" horizontal formato="moeda" titulo="Faturamento" :rotulos="con.map((x) => x.consultor)" :valores="con.map((x) => x.faturamentoTotal)" />
        </div>
        <div class="min-w-0 rounded border border-ink-200 bg-white p-4 shadow-cartao dark:border-night-700 dark:bg-night-900">
          <h2 class="mb-2 font-semibold text-ink-900 dark:text-mist-100">Serviços mais contratados</h2>
          <BaseChart tipo="bar" horizontal titulo="Contratos" :rotulos="ser.map((x) => x.servico)" :valores="ser.map((x) => x.contratos)" />
        </div>
        <div class="min-w-0 rounded border border-ink-200 bg-white p-4 shadow-cartao dark:border-night-700 dark:bg-night-900 lg:col-span-2">
          <h2 class="mb-2 font-semibold text-ink-900 dark:text-mist-100">Contratações por mês</h2>
          <BaseChart tipo="line" titulo="Clientes" :rotulos="mes.map((x) => x.mes)" :valores="mes.map((x) => x.clientes)" />
        </div>
      </div>

      <div v-if="top.length" class="mt-6 min-w-0 rounded border border-ink-200 bg-white p-4 shadow-cartao dark:border-night-700 dark:bg-night-900">
        <h2 class="mb-2 font-semibold text-ink-900 dark:text-mist-100">Maiores clientes</h2>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[34rem] text-sm">
            <thead class="border-b border-ink-200 text-left text-ink-600 dark:border-night-700 dark:text-mist-300">
              <tr><th class="p-2 font-semibold">Código</th><th class="p-2 font-semibold">Cliente</th><th class="p-2 font-semibold">Segmento</th><th class="p-2 font-semibold">Nível</th><th class="p-2 text-right font-semibold">Faturamento anual</th></tr>
            </thead>
            <tbody class="text-ink-900 dark:text-mist-100">
              <tr v-for="c in top" :key="c.codigo" class="border-t border-ink-200/60 dark:border-night-700/60">
                <td class="p-2 tabular-nums">{{ c.codigo }}</td><td class="p-2">{{ c.nome }}</td><td class="p-2">{{ c.segmento }}</td><td class="p-2">{{ c.nivel }}</td><td class="p-2 text-right tabular-nums">{{ moeda(c.faturamento) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <TestesEstatisticos v-if="d.testes" :testes="d.testes" />

      <div v-if="insights.length" class="mt-6 rounded border border-brand-500/40 bg-brand-500/10 p-4">
        <h2 class="mb-2 font-semibold text-ink-900 dark:text-mist-100">O que os dados mostram</h2>
        <ul class="list-disc space-y-1 pl-5 text-sm text-ink-900 dark:text-mist-100"><li v-for="i in insights" :key="i">{{ i }}</li></ul>
      </div>
      <p class="mt-4 text-xs text-ink-600 dark:text-mist-300">Linhas recebidas: {{ numero(d.qualidade?.linhasRecebidas) }} · válidas: {{ numero(d.qualidade?.linhasValidas) }}</p>
    </template>
  </section>
</template>
