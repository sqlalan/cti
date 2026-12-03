from __future__ import annotations

import logging
import time

import pandas as pd

from analise import calcular
from limpeza import tratar

log = logging.getLogger("analytics")


def processar_lote(engine, arquivo_nome: str, linhas: list[dict], recebidas: int,
                   invalidas: int = 0, com_aviso: int = 0) -> int:
    import banco
    inicio = time.perf_counter()
    ms = lambda: int((time.perf_counter() - inicio) * 1000)
    lote_id = banco.criar_lote(engine, arquivo_nome, recebidas, len(linhas), invalidas, com_aviso)
    banco.registrar_telemetria(engine, "UPLOAD_PLANILHA", True, len(linhas), ms(),
                               f"{arquivo_nome}: lote {lote_id} criado com {len(linhas)} linha(s) válida(s)")
    try:
        if not linhas:
            raise ValueError("o backend não enviou linhas válidas")
        bruto = pd.DataFrame(linhas).astype(object)
        res = tratar(bruto)
        payload = calcular(res, recebidas)
        banco.gravar_resultado(engine, lote_id, res.tratado, payload, len(res.rejeitadas))
        log.info("Lote %s processado.", lote_id)
        banco.registrar_telemetria(engine, "EXECUCAO_SCRIPT", True, len(res.tratado), ms(),
                                   f"Lote {lote_id} processado pelo Python")
        return lote_id
    except Exception as e:
        log.exception("Falha no lote %s", lote_id)
        banco.marcar_erro(engine, lote_id, f"Falha no ETL: {e}")
        banco.registrar_telemetria(engine, "EXECUCAO_SCRIPT", False, None, ms(),
                                   f"Lote {lote_id}: Falha no ETL: {e}")
        raise
