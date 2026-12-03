package br.com.cti.insights.exception;

public class TentativasExcedidasException extends RuntimeException {

	public TentativasExcedidasException(long minutos) {
		super("Muitas tentativas de login. Tente de novo em " + minutos + (minutos == 1 ? " minuto" : " minutos"));
	}

}
