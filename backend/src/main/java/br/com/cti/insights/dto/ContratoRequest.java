package br.com.cti.insights.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record ContratoRequest(@NotBlank @Size(max = 80) String servico,

		@NotNull @PastOrPresent LocalDate dataInicio) {

}
