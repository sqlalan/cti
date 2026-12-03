package br.com.cti.insights.exception;

import org.springframework.http.HttpStatus;

public class ProcessamentoException extends RuntimeException {

	private final HttpStatus status;

	public ProcessamentoException(HttpStatus status, String mensagem) {
		super(mensagem);
		this.status = status;
	}

	public HttpStatus getStatus() {
		return status;
	}

}
