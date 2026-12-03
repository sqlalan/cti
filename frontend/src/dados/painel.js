export function formatarData(data, formato = 'curto') {
  if (formato === 'curto') {
    return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  }
  if (formato === 'mes') {
    const mes = data.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
    return `${mes}/${String(data.getFullYear()).slice(2)}`
  }
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}
