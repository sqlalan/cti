import logging
import os
from typing import Any

from fastapi import FastAPI, Header, HTTPException
import pandas as pd
from pydantic import BaseModel
from sqlalchemy import text

import config
from analise import calcular
from limpeza import tratar
from main import processar_lote

log = logging.getLogger("analytics")
app = FastAPI(title="CTI Insights — ETL em Python")
_engine = None


class Pedido(BaseModel):
    arquivoNome: str = "planilha"
    recebidas: int
    invalidas: int = 0
    comAviso: int = 0
    linhas: list[dict[str, Any]]


def _engine_azure():
    global _engine
    if _engine is None:
        import banco
        _engine = banco.criar_engine()
    return _engine


@app.get("/saude")
def saude() -> dict:
    return {"status": "ok"}


def _conferir_chave(x_etl_key: str | None) -> None:
    chave = os.getenv("ETL_API_KEY", "").strip()
    if chave and x_etl_key != chave:
        raise HTTPException(status_code=401, detail="Chave do ETL inválida.")


@app.post("/etl")
def etl(pedido: Pedido, x_etl_key: str | None = Header(default=None)) -> dict:
    _conferir_chave(x_etl_key)
    if not pedido.linhas:
        raise HTTPException(status_code=422, detail="Nenhuma linha válida foi enviada.")
    try:
        lote_id = processar_lote(_engine_azure(), pedido.arquivoNome, pedido.linhas,
                                 pedido.recebidas, pedido.invalidas, pedido.comAviso)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Falha no ETL: {e}")
    return {"ok": True, "loteId": lote_id}


@app.post("/testar")
def testar(linhas: list[dict[str, Any]]) -> dict:
    res = tratar(pd.DataFrame(linhas).astype(object))
    return calcular(res, len(linhas))


@app.get("/lotes")
def listar_lotes(x_etl_key: str | None = Header(default=None)):
    _conferir_chave(x_etl_key)
    with _engine_azure().connect() as conn:
        sql = text("SELECT id, arquivo_nome, status FROM upload_lote")
        linhas = conn.execute(sql).mappings().all()
    return [dict(l) for l in linhas]
