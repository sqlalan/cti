import axios from 'axios'

function enderecoDaApi(configurado) {
  const base = (configurado || 'http://localhost:8080').replace(/\/+$/, '')
  return base.endsWith('/api') ? base : `${base}/api`
}

export const api = axios.create({
  baseURL: enderecoDaApi(import.meta.env.VITE_API_URL),
})

let lerToken = () => null
let aoExpirar = () => {}

export function configurarSessao({ token, expirou }) {
  lerToken = token
  aoExpirar = expirou
}

api.interceptors.request.use((config) => {
  const token = lerToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (resposta) => resposta,
  (erro) => {
    if (erro.response?.status === 401 && erro.config?.headers?.Authorization) {
      aoExpirar(erro.response.data?.mensagem)
    }
    return Promise.reject(erro)
  },
)

export function mensagemDeErro(erro) {
  const dados = erro.response?.data
  if (!erro.response) {
    return 'Não foi possível falar com o servidor. Tente de novo em instantes.'
  }
  if (dados?.erro) {
    return dados.erro
  }
  if (dados?.campos) {
    return Object.values(dados.campos)[0]
  }
  return dados?.mensagem || 'Algo deu errado. Tente de novo.'
}

const corpo = (resposta) => resposta.data

export const uploadService = {
  enviarValidadas: (linhas, { arquivo, recebidas, comAviso }) =>
    api.post('/uploads/validadas', linhas, { params: { arquivo, recebidas, comAviso } }).then(corpo),
  listar: () => api.get('/uploads').then(corpo),
}

export const adminService = {
  listar: (status) => api.get('/admin/usuarios', { params: { status } }).then(corpo),
  alterarStatus: (id, status) => api.patch(`/admin/usuarios/${id}/status`, { status }).then(corpo),
  alterarPerfil: (id, perfil) => api.patch(`/admin/usuarios/${id}/perfil`, { perfil }).then(corpo),
}

export const dashboardService = {
  obter: (loteId) => api.get('/dashboard', { params: { loteId } }).then(corpo),
  lotes: () => api.get('/dashboard/lotes').then(corpo),
}
