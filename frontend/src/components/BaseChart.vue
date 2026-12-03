<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { Chart, registerables } from 'chart.js'
import { compactar } from './graficos/escala'

Chart.register(...registerables)

const props = defineProps({
  tipo: { type: String, default: 'bar' },
  rotulos: { type: Array, default: () => [] },
  valores: { type: Array, default: () => [] },
  titulo: { type: String, default: '' },
  horizontal: Boolean,
  formato: { type: String, default: 'inteiro' },
  cores: { type: [Array, Object], default: null },
})

const canvas = ref(null)
let grafico = null

const TEMA = {
  claro: { serie: '#3f77c4', texto: '#5a6b80', grade: '#d9e0e6' },
  escuro: { serie: '#5b95e0', texto: '#9fb0c2', grade: '#24405f' },
}
const escuro = window.matchMedia('(prefers-color-scheme: dark)')

const moeda = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

function coresDoTema() {
  if (!props.cores || Array.isArray(props.cores)) return props.cores
  return escuro.matches ? props.cores.escuro : props.cores.claro
}

function desenhar() {
  grafico?.destroy()
  const rosca = props.tipo === 'doughnut'
  const tema = escuro.matches ? TEMA.escuro : TEMA.claro
  const eixoValor = props.horizontal ? 'x' : 'y'
  const eixoNomes = props.horizontal ? 'y' : 'x'
  const emReais = props.formato === 'moeda'

  grafico = new Chart(canvas.value, {
    type: props.tipo,
    data: {
      labels: props.rotulos,
      datasets: [{
        label: props.titulo,
        data: props.valores,
        backgroundColor: coresDoTema() ?? tema.serie,
        borderColor: rosca ? (escuro.matches ? '#122438' : '#ffffff') : tema.serie,
        borderWidth: 2,
        borderRadius: props.tipo === 'bar' ? 4 : 0,
        tension: 0,
        pointRadius: props.tipo === 'line' ? 3 : 0,
      }],
    },
    options: {
      indexAxis: props.horizontal ? 'y' : 'x',
      responsive: true, maintainAspectRatio: false,
      color: tema.texto,
      plugins: {
        legend: { display: rosca, position: 'bottom', labels: { color: tema.texto, usePointStyle: true } },
        tooltip: { callbacks: { label: (c) => ` ${emReais ? moeda(c.parsed[eixoValor] ?? c.parsed) : (c.parsed[eixoValor] ?? c.parsed).toLocaleString('pt-BR')}` } },
      },
      scales: rosca ? {} : {
        [eixoValor]: {
          beginAtZero: true,
          grid: { color: tema.grade },
          ticks: {
            color: tema.texto,
            precision: 0,
            callback: (v) => (emReais ? compactar(v, { moeda: true }) : Number(v).toLocaleString('pt-BR')),
          },
        },
        [eixoNomes]: { grid: { display: false }, ticks: { color: tema.texto } },
      },
    },
  })
}

onMounted(() => {
  desenhar()
  escuro.addEventListener('change', desenhar)
})
watch(() => [props.rotulos, props.valores], desenhar)
onBeforeUnmount(() => {
  escuro.removeEventListener('change', desenhar)
  grafico?.destroy()
})
</script>

<template>
  <div class="h-64">
    <canvas ref="canvas"></canvas>
  </div>
</template>
