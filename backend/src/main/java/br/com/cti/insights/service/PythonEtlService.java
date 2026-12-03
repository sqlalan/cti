package br.com.cti.insights.service;

import br.com.cti.insights.config.AppProperties;
import br.com.cti.insights.dto.ClienteDTO;
import br.com.cti.insights.exception.ProcessamentoException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class PythonEtlService {
    private static final Logger log = LoggerFactory.getLogger(PythonEtlService.class);

    static final String INDISPONIVEL = "O processamento está indisponível no momento. Tente enviar de novo em alguns minutos.";
    static final String FALHOU = "Não foi possível processar esta planilha. Tente enviar de novo em alguns minutos; se continuar, avise o suporte.";

    private final String url;
    private final String chave;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ObjectMapper json;
    public PythonEtlService(AppProperties props, ObjectMapper json) {
        this.url = props.etl() == null || props.etl().url() == null || props.etl().url().isBlank()
                ? "http://localhost:8000/etl" : props.etl().url().trim();
        this.chave = props.etl() == null || props.etl().key() == null ? "" : props.etl().key().trim();
        this.json = json;
    }

    public Long enviar(String arquivoNome, int recebidas, int invalidas, int comAviso, List<ClienteDTO> linhas) {
        List<Map<String, Object>> validas = new ArrayList<>();
        for (int i = 0; i < linhas.size(); i++) {
            ClienteDTO c = linhas.get(i);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("linha", i + 1);
            m.put("codigo_cliente", c.codigoCliente());
            m.put("nome_cliente", c.nomeCliente());
            m.put("consultor", c.consultor());
            m.put("segmento", c.segmento());
            m.put("nivel_cliente", c.nivelCliente());
            m.put("faturamento_anual", BigDecimal.valueOf(c.faturamentoAnual()).setScale(2, RoundingMode.HALF_UP));
            m.put("servicos_contratados", c.servicosContratados());
            m.put("data_contratacao", c.dataContratacao());
            m.put("cidade", c.cidade() == null || c.cidade().isBlank() ? null : c.cidade());
            m.put("uf", c.uf() == null || c.uf().isBlank() ? null : c.uf());
            validas.add(m);
        }

        Map<String, Object> pedido = new LinkedHashMap<>();
        pedido.put("arquivoNome", arquivoNome);
        pedido.put("recebidas", recebidas);
        pedido.put("invalidas", invalidas);
        pedido.put("comAviso", comAviso);
        pedido.put("linhas", validas);

        try {
            log.info("Enviando {} linhas de {} ao Python: POST {}", validas.size(), arquivoNome, url);
            HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofMinutes(5))
                    .header("Content-Type", "application/json; charset=utf-8")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(pedido)));
            if (!chave.isEmpty()) req.header("X-ETL-Key", chave);
            HttpResponse<String> resp = http.send(req.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() != 200) {
                throw falha("O serviço Python respondeu " + resp.statusCode() + ": " + resp.body(), HttpStatus.BAD_GATEWAY, FALHOU);
            }
            JsonNode corpo = json.readTree(resp.body());
            Long loteId = corpo.path("loteId").asLong();
            log.info("Lote {} processado pelo Python", loteId);
            return loteId;
        } catch (IOException e) {
            throw falha("Não foi possível falar com o serviço Python em " + url + " (ele está ligado? uvicorn api:app --port 8000).",
                    HttpStatus.SERVICE_UNAVAILABLE, INDISPONIVEL);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw falha("Envio ao Python interrompido.", HttpStatus.SERVICE_UNAVAILABLE, INDISPONIVEL);
        }
    }

    private ProcessamentoException falha(String motivo, HttpStatus status, String mensagem) {
        log.error("ETL de planilha: {}", motivo);
        return new ProcessamentoException(status, mensagem);
    }
}
