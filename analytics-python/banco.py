from __future__ import annotations

import json
import logging
from datetime import datetime, timezone

import pandas as pd
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Connection, Engine

from config import database_url

log = logging.getLogger("analytics")


def criar_engine() -> Engine:
    return create_engine(database_url(), pool_pre_ping=True)


def agora_utc() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def criar_lote(engine: Engine, arquivo_nome: str, recebidas: int, validas: int,
               invalidas: int, com_aviso: int) -> int:
    with engine.begin() as conn:
        return conn.execute(text("""
            INSERT INTO upload_lote (arquivo_nome, enviado_em, status, total_linhas, linhas_validas,
                                     linhas_invalidas, linhas_com_aviso, mensagem)
            VALUES (:arquivo, :enviado, 'PROCESSANDO', :total, :validas, :invalidas, :aviso, 'Processando...')
            RETURNING id
        """), {
            "arquivo": (arquivo_nome or "planilha")[:255], "enviado": datetime.now(timezone.utc),
            "total": recebidas, "validas": validas, "invalidas": invalidas, "aviso": com_aviso,
        }).scalar_one()


def registrar_telemetria(engine: Engine, evento: str, sucesso: bool, registros: int | None,
                         duracao_ms: int, mensagem: str) -> None:
    try:
        with engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO telemetria (evento, sucesso, registros_processados, duracao_ms, mensagem, data_hora)
                VALUES (:evento, :sucesso, :registros, :duracao, :mensagem, :data)
            """), {"evento": evento, "sucesso": sucesso, "registros": registros, "duracao": duracao_ms,
                    "mensagem": mensagem[:500], "data": agora_utc()})
    except Exception:
        log.exception("Não foi possível gravar a telemetria (%s)", evento)


def marcar_erro(engine: Engine, lote_id: int, mensagem: str) -> None:
    with engine.begin() as conn:
        conn.execute(text("UPDATE upload_lote SET status = 'ERRO', mensagem = :m WHERE id = :id"),
                     {"id": lote_id, "m": mensagem[:480]})


def gravar_resultado(engine: Engine, lote_id: int, tratado: pd.DataFrame, payload: dict, rejeitadas_etl: int) -> None:
    with engine.begin() as conn:
        consultores: dict[str, int] = {}
        segmentos: dict[str, int] = {}
        servicos: dict[str, int] = {}

        def id_de(tabela: str, nome: str, cache: dict[str, int]) -> int:
            if nome not in cache:
                conn.execute(text(f"INSERT INTO {tabela} (nome) VALUES (:n) ON CONFLICT (nome) DO NOTHING"), {"n": nome})
                cache[nome] = conn.execute(text(f"SELECT id FROM {tabela} WHERE nome = :n"), {"n": nome}).scalar_one()
            return cache[nome]

        for r in tratado.itertuples(index=False):
            cliente_id = conn.execute(text("""
                INSERT INTO cliente (lote_id, codigo_cti, nome, consultor_id, segmento_id, nivel, faturamento_anual, cidade, uf)
                VALUES (:lote, :codigo, :nome, :consultor, :segmento, :nivel, :fat, :cidade, :uf)
                RETURNING id
            """), {
                "lote": lote_id, "codigo": r.codigo_cliente[:60], "nome": r.nome_cliente[:255],
                "consultor": id_de("consultor", r.consultor[:120], consultores),
                "segmento": id_de("segmento", r.segmento[:60], segmentos),
                "nivel": r.nivel_cliente, "fat": round(float(r.faturamento_anual), 2),
                "cidade": r.cidade[:120] if isinstance(r.cidade, str) else None,
                "uf": r.uf if isinstance(r.uf, str) else None,
            }).scalar_one()
            for nome_servico in r.servicos:
                conn.execute(text("""
                    INSERT INTO contrato (cliente_id, servico_id, data_contratacao) VALUES (:c, :s, :d)
                """), {"c": cliente_id, "s": id_de("servico", nome_servico[:120], servicos),
                       "d": r.data_contratacao.date()})

        conn.execute(text("INSERT INTO estatistica_lote (lote_id, gerado_em, resultado) VALUES (:l, :g, :r)"),
                     {"l": lote_id, "g": agora_utc(), "r": json.dumps(payload, ensure_ascii=False)})

        mensagem = f"ETL concluído: {len(tratado)} clientes tratados"
        if rejeitadas_etl:
            mensagem += f", {rejeitadas_etl} linhas recusadas na limpeza"
        conn.execute(text("UPDATE upload_lote SET status = 'PROCESSADO', mensagem = :m WHERE id = :id"),
                     {"id": lote_id, "m": mensagem + "."})
    log.info("Lote %s gravado: %s clientes, %s consultores, %s segmentos, %s serviços",
             lote_id, len(tratado), len(consultores), len(segmentos), len(servicos))
