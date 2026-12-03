package br.com.cti.insights.dto;

import java.time.Instant;
import tools.jackson.databind.JsonNode;

public record DashboardDTO(UploadLoteDTO lote, Instant geradoEm, JsonNode estatisticas) {

}
