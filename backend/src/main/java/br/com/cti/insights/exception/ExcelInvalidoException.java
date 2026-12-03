package br.com.cti.insights.exception;

public class ExcelInvalidoException extends RuntimeException {

	public ExcelInvalidoException(String mensagem) {
		super(mensagem);
	}

	public ExcelInvalidoException(String mensagem, Throwable causa) {
		super(mensagem, causa);
	}

}
