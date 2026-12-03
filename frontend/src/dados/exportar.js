export const hoje = () => new Date().toISOString().slice(0, 10)

function protegerCelula(texto) {
  const valor = String(texto ?? '')
  const perigosa = /^[=+\-@\t\r]/.test(valor)
  const escapada = (perigosa ? `'${valor}` : valor).replace(/"/g, '""')
  return `"${escapada}"`
}

function baixar(conteudo, nome) {
  const url = URL.createObjectURL(conteudo)
  const ancora = document.createElement('a')
  ancora.href = url
  ancora.download = nome

  document.body.appendChild(ancora)
  ancora.click()
  ancora.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function baixarCsv(nome, { colunas, linhas }) {
  const texto = [
    colunas.map(([titulo]) => protegerCelula(titulo)).join(';'),
    ...linhas.map((linha) => colunas.map(([, obter]) => protegerCelula(obter(linha))).join(';')),
  ].join('\r\n')

  baixar(new Blob(['﻿' + texto], { type: 'text/csv;charset=utf-8;' }), nome)
}

export async function baixarXlsx(nome, abas) {
  const XLSX = await import('xlsx')
  const pasta = XLSX.utils.book_new()
  for (const aba of abas) {
    const matriz = [aba.colunas.map(([titulo]) => titulo), ...aba.linhas.map((linha) => aba.colunas.map(([, obter]) => obter(linha) ?? ''))]
    const planilha = XLSX.utils.aoa_to_sheet(matriz)
    planilha['!cols'] = matriz[0].map((_, c) => ({
      wch: Math.min(60, Math.max(...matriz.map((l) => String(l[c] ?? '').length)) + 2),
    }))
    XLSX.utils.book_append_sheet(pasta, planilha, aba.nome.replace(/[:\\/?*[\]]/g, '-').slice(0, 31))
  }
  XLSX.writeFile(pasta, nome)
}
