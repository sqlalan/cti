import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import {
  TIPOS_AVISO,
  TIPOS_ERRO,
  resumir,
  rotularTipo,
  tratarLinhas,
} from '../dados/esquemaPlanilha'
import { useNotificacoesStore } from './notificacoes'
import { explicarLote } from '../dados/lote'
import { api, dashboardService, mensagemDeErro, uploadService } from '../services/api'

export const FORMATOS = ['.xlsx', '.xls', '.csv']
export const TAMANHO_MAXIMO = 25 * 1024 * 1024

export function formatarTamanho(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

function linhas(quantidade) {
  return `${quantidade.toLocaleString('pt-BR')} ${quantidade === 1 ? 'linha' : 'linhas'}`
}

function extensao(nome) {
  const ponto = nome.lastIndexOf('.')
  return ponto === -1 ? '' : nome.slice(ponto).toLowerCase()
}

function dataIso(data) {
  if (!(data instanceof Date)) return null
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')
  return `${data.getFullYear()}-${mes}-${dia}`
}

function paraClienteDTO(registro) {
  return {
    codigoCliente: registro.codigo,
    nomeCliente: registro.nome,
    consultor: registro.consultor,
    segmento: registro.segmento,
    nivelCliente: registro.nivel,
    faturamentoAnual: registro.faturamento,
    servicosContratados: registro.servicos.join(';'),
    dataContratacao: dataIso(registro.contratacao),
    cidade: registro.cidade || '',
    uf: registro.uf || '',
  }
}

async function lerMatriz(arquivo) {
  const XLSX = await import('xlsx')
  const buffer = await arquivo.arrayBuffer()
  let pasta

  if (extensao(arquivo.name) === '.csv') {
    let texto = new TextDecoder('utf-8').decode(buffer)
    if (texto.includes('�')) {
      texto = new TextDecoder('windows-1252').decode(buffer)
    }
    pasta = XLSX.read(texto, { type: 'string', raw: true })
  } else {
    pasta = XLSX.read(buffer, { type: 'array', cellDates: true })
  }

  const [primeira, ...demais] = pasta.SheetNames
  if (!primeira) throw new Error('O arquivo não tem nenhuma aba')

  const matriz = XLSX.utils.sheet_to_json(pasta.Sheets[primeira], {
    header: 1,
    raw: true,
    defval: '',
    blankrows: false,
  })

  return { matriz, aba: primeira, abasIgnoradas: demais }
}

export const useUploadStore = defineStore('upload', () => {
  const notificacoes = useNotificacoesStore()

  const arquivo = shallowRef(null)
  const nomeArquivo = ref('')
  const dataUpload = ref(null)
  const tamanhoArquivo = ref(0)

  const dadosBrutos = shallowRef([])

  const dadosValidos = ref([])
  const dadosInvalidos = ref([])
  const avisos = ref([])
  const colunasIgnoradas = ref([])
  const aba = ref('')
  const abasIgnoradas = ref([])

  const estado = ref('vazio')
  const falha = ref('')

  const lote = ref(null)
  const resumoEtl = ref(null)
  const semRespostaEtl = ref(false)
  const inicioEnvio = ref(null)
  const duracaoEnvio = ref(null)

  const validacaoServidor = ref(null)

  let idOperacao = null

  const quantidadeValidas = computed(() => dadosValidos.value.length)
  const quantidadeInvalidas = computed(() => dadosInvalidos.value.length)
  const quantidadeLinhas = computed(() => quantidadeValidas.value + quantidadeInvalidas.value)

  const percentualValidos = computed(() =>
    quantidadeLinhas.value === 0 ? 0 : (quantidadeValidas.value / quantidadeLinhas.value) * 100,
  )

  const temDados = computed(() => quantidadeValidas.value > 0)

  const resumo = computed(() =>
    quantidadeLinhas.value === 0
      ? null
      : resumir(dadosValidos.value, dadosInvalidos.value, avisos.value, colunasIgnoradas.value),
  )

  const totalFaturamento = computed(() => resumo.value?.faturamentoTotal ?? 0)

  const faturamentoMedio = computed(() =>
    quantidadeValidas.value === 0
      ? 0
      : Math.round((totalFaturamento.value / quantidadeValidas.value) * 100) / 100,
  )

  const quantidadeClientes = computed(() => {
    const codigos = [...dadosValidos.value, ...dadosInvalidos.value]
      .map((linha) => linha.codigo)
      .filter((codigo) => codigo && codigo !== '—')
    return new Set(codigos).size
  })

  const erros = computed(() =>
    dadosInvalidos.value.map((item) => `Linha ${item.linha}: ${item.motivo}`),
  )

  const ocorrencias = computed(() =>
    dadosInvalidos.value.flatMap((item) =>
      (item.problemas ?? []).map((problema) => ({
        linha: item.linha,
        codigo: item.codigo,
        nome: item.nome,
        campo: problema.coluna,
        tipo: problema.tipo,
        rotulo: rotularTipo(problema.tipo),
        descricao: problema.mensagem,
      })),
    ),
  )

  const totalOcorrencias = computed(() => ocorrencias.value.length)

  const errosPorTipo = computed(() => {
    const contagem = new Map()
    for (const ocorrencia of ocorrencias.value) {
      contagem.set(ocorrencia.tipo, (contagem.get(ocorrencia.tipo) ?? 0) + 1)
    }
    return TIPOS_ERRO.map(({ tipo, rotulo }) => ({
      tipo,
      rotulo,
      quantidade: contagem.get(tipo) ?? 0,
    }))
  })

  const avisosPorTipo = computed(() => {
    const contagem = new Map()
    for (const aviso of avisos.value) {
      contagem.set(aviso.tipo, (contagem.get(aviso.tipo) ?? 0) + 1)
    }
    return TIPOS_AVISO.map(({ tipo, rotulo }) => ({
      tipo,
      rotulo,
      quantidade: contagem.get(tipo) ?? 0,
    }))
  })

  const quadroValidacao = computed(() => [
    ...errosPorTipo.value,
    { tipo: 'validos', rotulo: 'Registros válidos', quantidade: quantidadeValidas.value },
  ])

  const carregando = computed(() => estado.value === 'lendo' || estado.value === 'enviando')

  const statusValidacao = computed(() => {
    if (quantidadeLinhas.value > 0) {
      return quantidadeInvalidas.value === 0 ? 'Arquivo válido' : 'Arquivo possui inconsistências'
    }
    if (estado.value === 'lendo') return 'Lendo planilha'
    if (estado.value === 'falha') return 'Arquivo não lido'
    return 'Aguardando arquivo'
  })

  const podeValidar = computed(
    () =>
      temDados.value &&
      (estado.value === 'pronto' || estado.value === 'falha') &&
      validacaoServidor.value?.status !== 'validando',
  )

  const etapaEtl = computed(() => {
    const status = lote.value?.status
    if (!status) return null
    if (status === 'PROCESSADO') return 'concluido'
    if (status === 'ERRO') return 'erro'
    return 'processando'
  })

  const podeEnviar = computed(
    () =>
      validacaoServidor.value?.status === 'aprovado' &&
      (podeValidar.value || (estado.value === 'enviado' && etapaEtl.value === 'erro')),
  )

  function limpar() {
    arquivo.value = null
    nomeArquivo.value = ''
    dataUpload.value = null
    tamanhoArquivo.value = 0
    dadosBrutos.value = []
    dadosValidos.value = []
    dadosInvalidos.value = []
    avisos.value = []
    colunasIgnoradas.value = []
    aba.value = ''
    abasIgnoradas.value = []
    estado.value = 'vazio'
    falha.value = ''
    pararAcompanhamento()
    lote.value = null
    resumoEtl.value = null
    semRespostaEtl.value = false
    inicioEnvio.value = null
    duracaoEnvio.value = null
    validacaoServidor.value = null
  }

  function validarDados() {
    const tratado = tratarLinhas(dadosBrutos.value)

    dadosValidos.value = tratado.dados
    dadosInvalidos.value = tratado.erros
    avisos.value = tratado.avisos
    colunasIgnoradas.value = tratado.colunasIgnoradas
  }

  function abrirOperacao(titulo, texto) {
    if (idOperacao) notificacoes.remover(idOperacao)
    idOperacao = notificacoes.notificar({ tipo: 'progresso', titulo, texto })
    return idOperacao
  }

  function recusar(titulo, detalhe) {
    limpar()
    estado.value = 'falha'
    falha.value = detalhe ? `${titulo} — ${detalhe}` : titulo

    if (idOperacao) notificacoes.remover(idOperacao)
    idOperacao = notificacoes.notificar({ tipo: 'erro', titulo, texto: detalhe })

    return false
  }

  async function carregar(entrada) {
    if (!entrada) {
      return recusar(
        'Nenhum arquivo recebido',
        'A seleção veio vazia — tente arrastar o arquivo de novo.',
      )
    }

    const tipo = extensao(entrada.name)
    if (!FORMATOS.includes(tipo)) {
      return recusar(
        'Formato não aceito',
        `${tipo ? `A extensão ${tipo} não é lida aqui.` : 'O arquivo não tem extensão.'} ` +
          `Envie ${FORMATOS.join(', ')}.`,
      )
    }
    if (entrada.size === 0) {
      return recusar(
        'Arquivo vazio',
        'O arquivo tem 0 byte — provavelmente a exportação da planilha falhou.',
      )
    }
    if (entrada.size > TAMANHO_MAXIMO) {
      return recusar(
        'Arquivo grande demais',
        `O limite é ${formatarTamanho(TAMANHO_MAXIMO)} e este tem ${formatarTamanho(entrada.size)}.`,
      )
    }

    limpar()
    arquivo.value = entrada
    nomeArquivo.value = entrada.name
    dataUpload.value = new Date()
    tamanhoArquivo.value = entrada.size
    estado.value = 'lendo'

    const notificacao = abrirOperacao('Lendo a planilha…', entrada.name)

    try {
      const lido = await lerMatriz(entrada)

      dadosBrutos.value = lido.matriz
      aba.value = lido.aba
      abasIgnoradas.value = lido.abasIgnoradas

      validarDados()
      estado.value = 'pronto'

      const validas = quantidadeValidas.value
      const comErro = quantidadeInvalidas.value

      if (!validas) {
        notificacoes.atualizar(notificacao, {
          tipo: 'erro',
          titulo: 'Nenhuma linha aproveitada',
          texto: `As ${linhas(comErro)} do arquivo falharam no tratamento. Os motivos estão na tabela da página.`,
        })
      } else if (comErro) {
        notificacoes.atualizar(notificacao, {
          tipo: 'aviso',
          titulo: 'Planilha lida com pendências',
          texto: `${linhas(validas)} prontas para envio e ${linhas(comErro)} de fora — confira "Linhas com erro" na página.`,
        })
      } else {
        notificacoes.atualizar(notificacao, {
          tipo: 'sucesso',
          titulo: 'Planilha lida',
          texto: `${linhas(validas)} prontas para envio, na aba ${lido.aba}.`,
        })
      }

      return validas > 0 ? validarNoServidor() : false
    } catch (erro) {
      estado.value = 'falha'
      falha.value = `Não foi possível ler a planilha: ${erro.message}`

      notificacoes.atualizar(notificacao, {
        tipo: 'erro',
        titulo: 'Não foi possível ler a planilha',
        texto: `${erro.message}. Verifique se o arquivo não está corrompido nem protegido por senha.`,
      })

      return false
    }
  }

  async function validarNoServidor() {
    if (!podeValidar.value) return false

    const validando = arquivo.value
    validacaoServidor.value = { status: 'validando', clientes: [], mensagem: '' }
    const notificacao = abrirOperacao(
      'Validando no servidor…',
      `${linhas(quantidadeValidas.value)} aprovadas no navegador`,
    )

    try {
      const { data } = await api.post('/clientes/validar', dadosValidos.value.map(paraClienteDTO))
      if (arquivo.value !== validando) return false
      validacaoServidor.value = { status: 'aprovado', clientes: data, mensagem: '' }
      const deFora = quantidadeInvalidas.value
      notificacoes.atualizar(notificacao, {
        tipo: deFora ? 'aviso' : 'sucesso',
        titulo: 'Servidor aprovou a planilha',
        texto:
          `${linhas(data.length)} conferidas e padronizadas pelo servidor.` +
          (deFora ? ` ${linhas(deFora)} de fora — confira "Linhas com erro" na página.` : ''),
      })
      return true
    } catch (erro) {
      if (arquivo.value !== validando) return false
      const mensagem = explicarRecusa(erro)
      validacaoServidor.value = { status: 'recusado', clientes: [], mensagem, semResposta: !erro.response }
      notificacoes.atualizar(notificacao, { tipo: 'erro', titulo: 'Servidor recusou a planilha', texto: mensagem })
      return false
    }
  }

  function explicarRecusa(erro) {
    const dados = erro.response?.data
    if (!dados?.posicao) return mensagemDeErro(erro)
    const linhaExcel = dadosValidos.value[dados.posicao - 1]?.linha
    return linhaExcel ? `Linha ${linhaExcel} da planilha: ${dados.erro}` : dados.erro
  }

  async function enviar() {
    if (!podeEnviar.value) return false

    pararAcompanhamento()
    estado.value = 'enviando'
    falha.value = ''
    lote.value = null
    resumoEtl.value = null
    semRespostaEtl.value = false
    inicioEnvio.value = Date.now()
    duracaoEnvio.value = null

    const notificacao = abrirOperacao(
      'Enviando e processando…',
      `${nomeArquivo.value} · ${linhas(quantidadeValidas.value)} validadas`,
    )

    try {
      const data = await uploadService.enviarValidadas(dadosValidos.value.map(paraClienteDTO), {
        arquivo: nomeArquivo.value,
        recebidas: quantidadeLinhas.value,
        comAviso: linhasComAviso(),
      })
      lote.value = data
      duracaoEnvio.value = Date.now() - inicioEnvio.value
      estado.value = 'enviado'

      notificacoes.atualizar(notificacao, {
        tipo: 'progresso',
        titulo: `Lote ${data.id} enviado`,
        texto: `${linhas(data.linhasValidas)} gravadas. Buscando os indicadores…`,
      })
      acompanharLote(notificacao)

      return true
    } catch (erro) {
      const mensagem = explicarRecusa(erro)
      estado.value = 'falha'
      falha.value = `Falha ao enviar: ${mensagem}`

      notificacoes.atualizar(notificacao, {
        tipo: 'erro',
        titulo: 'Falha no envio',
        texto: `${mensagem} A planilha continua carregada — dá para tentar de novo sem selecionar o arquivo outra vez.`,
      })

      return false
    }
  }

  function linhasComAviso() {
    const aprovadas = new Set(dadosValidos.value.map((d) => d.linha))
    return new Set(avisos.value.map((a) => a.linha).filter((l) => aprovadas.has(l))).size
  }

  const INTERVALO_ETL = 2000
  const LIMITE_ETL = 5 * 60 * 1000
  let timerEtl = null

  function pararAcompanhamento() {
    clearTimeout(timerEtl)
    timerEtl = null
  }

  function acompanharLote(notificacao) {
    pararAcompanhamento()
    const id = lote.value.id
    const inicio = Date.now()

    async function perguntar() {
      try {
        const resposta = await dashboardService.obter(id)
        if (lote.value?.id !== id) return
        lote.value = resposta.lote
        if (etapaEtl.value === 'concluido') {
          resumoEtl.value = resposta.estatisticas?.resumo ?? null
          notificacoes.atualizar(notificacao, {
            tipo: 'sucesso',
            titulo: 'Planilha processada',
            texto: `Lote ${id}: ${linhas(resposta.lote.linhasValidas)} gravadas e indicadores prontos em Gráficos.`,
          })
          return
        }
        if (etapaEtl.value === 'erro') {
          notificacoes.atualizar(notificacao, {
            tipo: 'erro',
            titulo: 'O processamento falhou',
            texto: explicarLote(resposta.lote),
          })
          return
        }
      } catch {
      }
      if (Date.now() - inicio > LIMITE_ETL) {
        semRespostaEtl.value = true
        return
      }
      timerEtl = setTimeout(perguntar, INTERVALO_ETL)
    }

    perguntar()
  }

  return {
    arquivo,
    nomeArquivo,
    dataUpload,
    tamanhoArquivo,
    dadosBrutos,
    dadosValidos,
    dadosInvalidos,
    avisos,
    colunasIgnoradas,
    aba,
    abasIgnoradas,
    estado,
    falha,
    lote,
    resumoEtl,
    semRespostaEtl,
    inicioEnvio,
    duracaoEnvio,
    validacaoServidor,
    quantidadeLinhas,
    quantidadeValidas,
    quantidadeInvalidas,
    percentualValidos,
    totalFaturamento,
    faturamentoMedio,
    quantidadeClientes,
    erros,
    ocorrencias,
    totalOcorrencias,
    errosPorTipo,
    avisosPorTipo,
    quadroValidacao,
    carregando,
    statusValidacao,
    temDados,
    resumo,
    podeValidar,
    podeEnviar,
    etapaEtl,
    limpar,
    validarDados,
    carregar,
    validarNoServidor,
    enviar,
  }
})
