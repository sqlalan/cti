package br.com.cti.insights.exception;

public class ColunaObrigatoriaException extends RuntimeException {

	private final String coluna;

	public ColunaObrigatoriaException(String coluna) {
		super("Coluna obrigatória ausente na planilha: " + coluna);
		this.coluna = coluna;
	}

	public String getColuna() {
		return coluna;
	}

}
