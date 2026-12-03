export function ticksBonitos(maximo, quantidade = 4, { inteiro = false } = {}) {
  if (!(maximo > 0)) return { topo: 1, cortes: [0, 1] }

  const passoBruto = maximo / quantidade
  const potencia = 10 ** Math.floor(Math.log10(passoBruto))
  const normalizado = passoBruto / potencia
  const escolhido =
    normalizado <= 1 ? 1 : normalizado <= 2 ? 2 : normalizado <= 2.5 ? 2.5 : normalizado <= 5 ? 5 : 10

  const passo = inteiro ? Math.max(1, Math.round(escolhido * potencia)) : escolhido * potencia
  const topo = Math.ceil(maximo / passo) * passo

  const cortes = []
  for (let valor = 0; valor <= topo + passo / 2; valor += passo) {
    cortes.push(Math.round(valor * 1000) / 1000)
  }
  return { topo, cortes }
}

export function formatarNumero(valor, casas = 0) {
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: casas })
}

export function compactar(valor, { moeda = false } = {}) {
  const abs = Math.abs(valor)
  let texto
  if (abs >= 1e6) texto = `${formatarNumero(valor / 1e6, 1)} mi`
  else if (abs >= 1e4) texto = `${formatarNumero(valor / 1e3, 1)} mil`
  else texto = formatarNumero(valor)
  return moeda ? `R$ ${texto}` : texto
}
