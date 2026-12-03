import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useLargura(alvo, larguraInicial = 640) {
  const largura = ref(larguraInicial)
  let observador = null

  onMounted(() => {
    if (!alvo.value) return
    observador = new ResizeObserver(([entrada]) => {
      const medida = entrada.contentRect.width
      if (medida > 0) largura.value = medida
    })
    observador.observe(alvo.value)
  })

  onBeforeUnmount(() => observador?.disconnect())

  return largura
}
