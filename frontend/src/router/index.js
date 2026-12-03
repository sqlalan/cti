import { createRouter, createWebHistory } from 'vue-router'
import AppLayout from '../layouts/AppLayout.vue'
import Home from '../pages/Home.vue'
import Login from '../pages/Login.vue'
import { useAuthStore } from '../stores/authStore'

const Cadastro = () => import('../pages/Cadastro.vue')
const DashboardView = () => import('../views/DashboardView.vue')
const Upload = () => import('../pages/Upload.vue')
const Relatorio = () => import('../pages/Relatorio.vue')
const NaoEncontrada = () => import('../pages/NaoEncontrada.vue')
const Usuarios = () => import('../pages/Usuarios.vue')

const routes = [
  { path: '/', name: 'home', component: Home },
  { path: '/login', name: 'login', component: Login },
  { path: '/cadastro', name: 'cadastro', component: Cadastro },
  {
    path: '/',
    component: AppLayout,
    meta: { requerLogin: true },
    children: [
      { path: 'dashboard', name: 'dashboard', component: DashboardView },
      { path: 'upload', name: 'upload', component: Upload },
      { path: 'relatorio', name: 'relatorio', component: Relatorio },
      { path: 'usuarios', name: 'usuarios', component: Usuarios, meta: { requerAdmin: true } },
    ],
  },

  { path: '/sidebar', redirect: { name: 'upload' } },
  { path: '/sidebar/:tela', redirect: (to) => `/${to.params.tela}` },

  { path: '/:caminho(.*)*', name: 'nao-encontrada', component: NaoEncontrada },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0 }
  },
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  if (to.matched.some((rota) => rota.meta.requerLogin) && !auth.logado) {
    return { name: 'login', query: { voltar: to.fullPath } }
  }
  if (to.matched.some((rota) => rota.meta.requerAdmin) && !auth.ehAdmin) {
    return { name: 'dashboard' }
  }
  if ((to.name === 'login' || to.name === 'cadastro') && auth.logado) {
    return { name: 'upload' }
  }
})

export default router
