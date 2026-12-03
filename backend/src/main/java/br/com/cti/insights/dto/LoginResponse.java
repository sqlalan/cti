package br.com.cti.insights.dto;

import java.time.Instant;

public record LoginResponse(String token, String tipo, Instant expiraEm, UsuarioDTO usuario) {

}
