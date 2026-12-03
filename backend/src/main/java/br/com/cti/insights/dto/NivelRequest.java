package br.com.cti.insights.dto;

import br.com.cti.insights.model.NivelCliente;
import jakarta.validation.constraints.NotNull;

public record NivelRequest(@NotNull NivelCliente nivel) {

}
