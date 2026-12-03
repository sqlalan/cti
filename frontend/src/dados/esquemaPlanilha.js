export const NIVEIS = ['A', 'B', 'C']

export const UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT',
  'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
]

export const SEGMENTOS = [
  { canonico: 'Indústria', sinonimos: ['industria', 'ind', 'industrial', 'fabrica'] },
  { canonico: 'Comércio', sinonimos: ['comercio', 'com', 'comercial', 'varejo'] },
  { canonico: 'Serviços', sinonimos: ['servicos', 'servico', 'serv'] },
  { canonico: 'Saúde', sinonimos: ['saude', 'hospitalar'] },
  { canonico: 'Tecnologia', sinonimos: ['tecnologia', 'tec', 'ti'] },
  { canonico: 'Educação', sinonimos: ['educacao', 'ensino', 'educacional'] },
]

export const SEPARADOR_SERVICOS = /[;,/]/

export const SERVICOS = [
  { canonico: 'Internet Dedicada', sinonimos: ['internet dedicada', 'internet'] },
  { canonico: 'Link Empresarial', sinonimos: ['link empresarial', 'link'] },
  { canonico: 'MPLS', sinonimos: ['mpls'] },
  { canonico: 'Firewall', sinonimos: ['firewall'] },
  { canonico: 'Backup', sinonimos: ['backup'] },
  { canonico: 'Cloud', sinonimos: ['cloud', 'nuvem'] },
]

export const TIPOS_ERRO = [
  { tipo: 'vazio', rotulo: 'Campos obrigatórios vazios' },
  { tipo: 'email', rotulo: 'E-mails inválidos' },
  { tipo: 'duplicado', rotulo: 'Registros duplicados' },
  { tipo: 'formato', rotulo: 'Dados fora do padrão' },
  { tipo: 'estrutura', rotulo: 'Problemas na estrutura do arquivo' },
]

export const TIPOS_AVISO = [
  { tipo: 'espacos', rotulo: 'Espaços extras removidos' },
  { tipo: 'padronizacao', rotulo: 'Textos padronizados' },
  { tipo: 'dicionario', rotulo: 'Valores fora do dicionário' },
]

export function rotularTipo(tipo) {
  return [...TIPOS_ERRO, ...TIPOS_AVISO].find((t) => t.tipo === tipo)?.rotulo ?? tipo
}

export const ESQUEMA = [
  {
    chave: 'codigo',
    rotulo: 'Código',
    apelidos: ['codigo cliente', 'codigo', 'cod cliente', 'cod'],
    obrigatoria: true,
    tratamento: 'codigo',
  },
  {
    chave: 'nome',
    rotulo: 'Cliente',
    apelidos: ['nome cliente', 'cliente', 'nome', 'razao social'],
    obrigatoria: true,
    tratamento: 'nomeProprio',
  },
  {
    chave: 'consultor',
    rotulo: 'Consultor',
    apelidos: ['consultor', 'vendedor', 'responsavel'],
    obrigatoria: true,
    tratamento: 'nomeProprio',
  },
  {
    chave: 'segmento',
    rotulo: 'Segmento',
    apelidos: ['segmento', 'setor', 'ramo'],
    obrigatoria: true,
    tratamento: 'segmento',
  },
  {
    chave: 'nivel',
    rotulo: 'Nível',
    apelidos: ['nivel cliente', 'nivel', 'classificacao', 'curva'],
    obrigatoria: true,
    tratamento: 'nivelABC',
  },
  {
    chave: 'faturamento',
    rotulo: 'Faturamento anual',
    apelidos: ['faturamento anual', 'faturamento', 'receita', 'valor'],
    obrigatoria: true,
    tratamento: 'moeda',
  },
  {
    chave: 'servicos',
    rotulo: 'Serviços',
    apelidos: ['servicos contratados', 'servicos', 'produtos'],
    obrigatoria: true,
    tratamento: 'listaServicos',
  },
  {
    chave: 'contratacao',
    rotulo: 'Contratação',
    apelidos: ['data contratacao', 'contratacao', 'data'],
    obrigatoria: true,
    tratamento: 'dataBR',
  },
  {
    chave: 'cidade',
    rotulo: 'Cidade',
    apelidos: ['cidade', 'municipio'],
    obrigatoria: false,
    tratamento: 'nomeProprio',
  },
  {
    chave: 'uf',
    rotulo: 'UF',
    apelidos: ['uf', 'estado', 'sigla'],
    obrigatoria: false,
    tratamento: 'uf',
  },
  {
    chave: 'email',
    rotulo: 'E-mail',
    apelidos: ['email', 'e mail', 'email cliente', 'email contato', 'contato'],
    obrigatoria: false,
    tratamento: 'email',
  },
]

function limpar(bruto) {
  if (bruto === null || bruto === undefined) return ''
  return String(bruto).replace(/[\s ]+/g, ' ').trim()
}

function semAcento(texto) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export function achatar(bruto) {
  return semAcento(limpar(bruto))
    .toLowerCase()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o'])

function nomeProprio(texto) {
  const limpo = limpar(texto)
  if (!limpo) return ''

  const gritado = limpo === limpo.toUpperCase()

  return limpo
    .split(' ')
    .map((palavra, indice) => {
      if (!palavra) return palavra
      const achatada = achatar(palavra)
      if (indice > 0 && PARTICULAS.has(achatada)) return achatada
      if (
        !gritado &&
        palavra.length <= 3 &&
        palavra === palavra.toUpperCase() &&
        /^[A-ZÀ-Ý]+$/.test(palavra)
      ) {
        return palavra
      }
      return palavra.charAt(0).toUpperCase() + palavra.slice(1).toLowerCase()
    })
    .join(' ')
}

function consultarDicionario(dicionario, bruto) {
  const chave = achatar(bruto)
  if (!chave) return null
  const achado = dicionario.find((item) => item.sinonimos.includes(chave))
  return achado ? achado.canonico : null
}

function maiuscula(texto) {
  if (!texto) return texto
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1)
}

const problemaDe = (tipo, coluna, mensagem) => ({ tipo, coluna, mensagem: maiuscula(mensagem) })

const avisoDe = (linha, coluna, tipo, mensagem) => ({
  linha,
  coluna,
  tipo,
  motivo: maiuscula(mensagem),
})

const erroFormato = (mensagem) => ({ tipo: 'formato', mensagem })

const TRATAMENTOS = {
  texto(bruto) {
    return { valor: limpar(bruto) }
  },

  codigo(bruto) {
    return { valor: limpar(bruto).toUpperCase() }
  },

  nomeProprio(bruto) {
    return { valor: nomeProprio(bruto) }
  },

  email(bruto) {
    const valor = limpar(bruto).toLowerCase()
    if (!valor) return { valor: '' }
    if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/.test(valor)) {
      return { valor, erro: { tipo: 'email', mensagem: `e-mail "${valor}" não é válido` } }
    }
    return { valor }
  },

  segmento(bruto) {
    const limpo = limpar(bruto)
    if (!limpo) return { valor: '' }

    const canonico = consultarDicionario(SEGMENTOS, limpo)
    if (canonico) return { valor: canonico }

    return {
      valor: nomeProprio(limpo),
      aviso: { tipo: 'dicionario', mensagem: `segmento "${limpo}" não está no dicionário` },
    }
  },

  nivelABC(bruto) {
    const valor = limpar(bruto).toUpperCase()
    if (!valor) return { valor: '' }
    if (!NIVEIS.includes(valor)) {
      return { valor, erro: erroFormato(`nível "${valor}" fora de A, B ou C`) }
    }
    return { valor }
  },

  moeda(bruto) {
    if (typeof bruto === 'number') {
      if (!Number.isFinite(bruto)) return { valor: null, erro: erroFormato('faturamento inválido') }
      if (bruto < 0) return { valor: bruto, erro: erroFormato('faturamento negativo') }
      return { valor: bruto }
    }

    const texto = limpar(bruto)
    if (!texto) return { valor: null }

    const semMoeda = texto.replace(/R\$/gi, '').replace(/[\s ]/g, '')
    const brasileiro = /^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(semMoeda) || /^-?\d+,\d+$/.test(semMoeda)
    const normalizado = brasileiro ? semMoeda.replace(/\./g, '').replace(',', '.') : semMoeda

    const numero = Number(normalizado)
    if (!Number.isFinite(numero)) {
      return { valor: null, erro: erroFormato(`faturamento "${texto}" não é numérico`) }
    }
    if (numero < 0) return { valor: numero, erro: erroFormato('faturamento negativo') }
    return { valor: numero }
  },

  listaServicos(bruto) {
    const texto = limpar(bruto)
    if (!texto) return { valor: [] }

    const desconhecidos = []
    const itens = []

    for (const pedaco of texto.split(SEPARADOR_SERVICOS)) {
      const limpo = limpar(pedaco)
      if (!limpo) continue
      const canonico = consultarDicionario(SERVICOS, limpo)
      if (canonico) {
        if (!itens.includes(canonico)) itens.push(canonico)
      } else {
        const apresentavel = nomeProprio(limpo)
        if (!itens.includes(apresentavel)) itens.push(apresentavel)
        desconhecidos.push(limpo)
      }
    }

    if (desconhecidos.length) {
      return {
        valor: itens,
        aviso: {
          tipo: 'dicionario',
          mensagem: `serviço não catalogado: ${desconhecidos.join(', ')}`,
        },
      }
    }
    return { valor: itens }
  },

  dataBR(bruto) {
    const texto = limpar(bruto)
    if (!texto) return { valor: null }

    if (bruto instanceof Date && !Number.isNaN(bruto.getTime())) return { valor: bruto }

    const partes = texto.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
    if (!partes) return { valor: null, erro: erroFormato(`data "${texto}" fora do formato dd/mm/aaaa`) }

    const [, dia, mes, ano] = partes.map(Number)
    const data = new Date(ano, mes - 1, dia)

    if (data.getDate() !== dia || data.getMonth() !== mes - 1 || data.getFullYear() !== ano) {
      return { valor: null, erro: erroFormato(`data "${texto}" não existe no calendário`) }
    }
    return { valor: data }
  },

  uf(bruto) {
    const valor = semAcento(limpar(bruto)).toUpperCase()
    if (!valor) return { valor: '' }
    if (!UFS.includes(valor)) {
      return { valor, erro: erroFormato(`UF "${valor}" não é uma sigla válida`) }
    }
    return { valor }
  },
}

export function casarCabecalho(cabecalho) {
  const achatado = cabecalho.map(achatar)
  const mapa = {}
  const usadas = new Set()

  for (const coluna of ESQUEMA) {
    const indice = achatado.findIndex((nome, i) => !usadas.has(i) && coluna.apelidos.includes(nome))
    if (indice !== -1) {
      mapa[coluna.chave] = indice
      usadas.add(indice)
    }
  }

  const faltando = ESQUEMA.filter((c) => c.obrigatoria && mapa[c.chave] === undefined).map(
    (c) => c.rotulo,
  )

  const ignoradas = cabecalho
    .map((nome, i) => ({ nome: limpar(nome), i }))
    .filter(({ nome, i }) => nome && !usadas.has(i))
    .map(({ nome }) => nome)

  return { mapa, faltando, ignoradas }
}

function linhaVazia(celulas) {
  return celulas.every((celula) => limpar(celula) === '')
}

function correcoesSilenciosas(bruto, valor, coluna) {
  if (typeof bruto !== 'string') return []

  const achados = []
  const aparado = limpar(bruto)

  if (aparado !== bruto) {
    achados.push({
      tipo: 'espacos',
      mensagem: `${coluna.rotulo}: espaço sobrando removido de "${bruto}"`,
    })
  }

  if (typeof valor === 'string' && aparado && valor !== aparado) {
    achados.push({
      tipo: 'padronizacao',
      mensagem: `${coluna.rotulo}: "${aparado}" padronizado para "${valor}"`,
    })
  }

  return achados
}

export function tratarLinhas(matriz) {
  const erroEstrutura = (linha, mensagem) => {
    const problemas = [problemaDe('estrutura', '—', mensagem)]
    return {
      linha,
      codigo: '—',
      nome: '(sem nome)',
      problemas,
      motivo: problemas[0].mensagem,
    }
  }

  if (!matriz.length) {
    return {
      dados: [],
      erros: [erroEstrutura(0, 'A planilha está vazia')],
      avisos: [],
      colunasIgnoradas: [],
    }
  }

  const [cabecalho, ...corpo] = matriz
  const { mapa, faltando, ignoradas } = casarCabecalho(cabecalho)

  if (faltando.length) {
    return {
      dados: [],
      erros: [
        erroEstrutura(
          1,
          `Cabeçalho sem a(s) coluna(s) obrigatória(s): ${faltando.join(', ')}`,
        ),
      ],
      avisos: [],
      colunasIgnoradas: ignoradas,
    }
  }

  const dados = []
  const erros = []
  const avisos = []
  const vistos = new Map()

  corpo.forEach((celulas, indice) => {
    const linha = indice + 2
    if (linhaVazia(celulas)) return

    const registro = {}
    const problemas = []

    for (const coluna of ESQUEMA) {
      const posicao = mapa[coluna.chave]
      const bruto = posicao === undefined ? '' : celulas[posicao]
      const { valor, erro, aviso } = TRATAMENTOS[coluna.tratamento](bruto)

      registro[coluna.chave] = valor

      if (erro) problemas.push(problemaDe(erro.tipo, coluna.rotulo, erro.mensagem))
      if (aviso) avisos.push(avisoDe(linha, coluna.rotulo, aviso.tipo, aviso.mensagem))

      if (!erro) {
        for (const achado of correcoesSilenciosas(bruto, valor, coluna)) {
          avisos.push(avisoDe(linha, coluna.rotulo, achado.tipo, achado.mensagem))
        }
      }

      const vazio = valor === '' || valor === null || (Array.isArray(valor) && !valor.length)
      if (!erro && coluna.obrigatoria && vazio) {
        problemas.push(problemaDe('vazio', coluna.rotulo, `${coluna.rotulo} em branco`))
      }
    }

    if (registro.codigo) {
      const anterior = vistos.get(registro.codigo)
      if (anterior) {
        problemas.push(
          problemaDe(
            'duplicado',
            'Código',
            `código ${registro.codigo} repetido (já apareceu na linha ${anterior})`,
          ),
        )
      } else {
        vistos.set(registro.codigo, linha)
      }
    }

    if (problemas.length) {
      erros.push({
        linha,
        codigo: registro.codigo || '—',
        nome: registro.nome || '(sem nome)',
        problemas,
        motivo: problemas.map((p) => p.mensagem).join('; '),
      })
      return
    }

    registro.linha = linha
    dados.push(registro)
  })

  return { dados, erros, avisos, colunasIgnoradas: ignoradas }
}

function agrupar(dados, obterChave) {
  const grupos = new Map()
  for (const registro of dados) {
    const chave = obterChave(registro) || '(em branco)'
    const atual = grupos.get(chave) ?? { chave, linhas: 0, faturamento: 0 }
    atual.linhas += 1
    atual.faturamento += registro.faturamento ?? 0
    grupos.set(chave, atual)
  }
  return [...grupos.values()]
}

export function resumir(dados, erros, avisos = [], colunasIgnoradas = []) {
  const emCentavos = (n) => Math.round(n * 100) / 100
  const ordenar = (lista) =>
    lista
      .map((g) => ({ ...g, faturamento: emCentavos(g.faturamento) }))
      .sort((a, b) => b.faturamento - a.faturamento || b.linhas - a.linhas)

  const porNivel = { A: 0, B: 0, C: 0 }
  const servicos = new Map()
  let faturamentoTotal = 0
  let inicio = null
  let fim = null

  for (const registro of dados) {
    if (porNivel[registro.nivel] !== undefined) porNivel[registro.nivel] += 1
    faturamentoTotal += registro.faturamento ?? 0

    for (const servico of registro.servicos ?? []) {
      servicos.set(servico, (servicos.get(servico) ?? 0) + 1)
    }

    const data = registro.contratacao
    if (data instanceof Date) {
      if (!inicio || data < inicio) inicio = data
      if (!fim || data > fim) fim = data
    }
  }

  return {
    linhas: dados.length + erros.length,
    validas: dados.length,
    comErro: erros.length,
    porNivel,
    porSegmento: ordenar(agrupar(dados, (r) => r.segmento)),
    porConsultor: ordenar(agrupar(dados, (r) => r.consultor)),
    porCidade: ordenar(agrupar(dados, (r) => r.cidade)),
    porServico: [...servicos.entries()]
      .map(([servico, clientes]) => ({ servico, clientes }))
      .sort((a, b) => b.clientes - a.clientes),
    faturamentoTotal: emCentavos(faturamentoTotal),
    periodo: inicio && fim ? { inicio, fim } : null,
    avisos,
    colunasIgnoradas,
  }
}
