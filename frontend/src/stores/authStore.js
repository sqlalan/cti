import { defineStore } from 'pinia'
import { api, mensagemDeErro } from '../services/api'

const CHAVES = ['cti_token', 'cti_expira_em', 'cti_usuario', 'cti_consultor', 'cti_email', 'cti_perfil']

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('cti_token') || '',
    expiraEm: localStorage.getItem('cti_expira_em') || '',
    usuario: localStorage.getItem('cti_usuario') || '',
    consultor: localStorage.getItem('cti_consultor') || '',
    email: localStorage.getItem('cti_email') || '',
    perfil: localStorage.getItem('cti_perfil') || '',
    contaCriada: '',
  }),

  getters: {
    logado: (state) => Boolean(state.token) && new Date(state.expiraEm) > new Date(),
    nomeExibicao: (state) => state.usuario || 'Usuário',
    ehAdmin: (state) => state.perfil === 'ADMIN',
  },

  actions: {
    async login(email, senha) {
      if (!email || !senha) {
        return 'Preencha e-mail e senha.'
      }
      try {
        const { data } = await api.post('/auth/login', { email, senha })
        this.entrar(data)
        return ''
      } catch (erro) {
        return mensagemDeErro(erro)
      }
    },

    async cadastrar(dados) {
      try {
        await api.post('/auth/register', dados)
      } catch (erro) {
        return mensagemDeErro(erro)
      }
      this.contaCriada = dados.email
      return ''
    },

    entrar({ token, expiraEm, usuario }) {
      this.token = token
      this.expiraEm = expiraEm
      this.usuario = usuario.nome
      this.consultor = usuario.consultor || ''
      this.email = usuario.email || ''
      this.perfil = usuario.perfil || ''

      localStorage.setItem('cti_token', this.token)
      localStorage.setItem('cti_expira_em', this.expiraEm)
      localStorage.setItem('cti_usuario', this.usuario)
      localStorage.setItem('cti_consultor', this.consultor)
      localStorage.setItem('cti_email', this.email)
      localStorage.setItem('cti_perfil', this.perfil)
    },

    logout() {
      this.token = ''
      this.expiraEm = ''
      this.usuario = ''
      this.consultor = ''
      this.email = ''
      this.perfil = ''

      for (const chave of [...CHAVES, 'cti_logado']) localStorage.removeItem(chave)
    },
  },
})
