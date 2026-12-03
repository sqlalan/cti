import { defineStore } from 'pinia'
import { ref } from 'vue'
import { adminService } from '../services/api'

export const useAdminStore = defineStore('admin', () => {
  const pendentes = ref(0)

  async function atualizarPendentes() {
    try {
      pendentes.value = (await adminService.listar('PENDENTE')).length
    } catch {
    }
  }

  return { pendentes, atualizarPendentes }
})
