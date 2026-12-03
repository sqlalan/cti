package br.com.cti.insights.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "insights")
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "classe", length = 30)
public abstract class Insight {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, length = 30)
	private String tipo;

	@Column(length = 1000)
	private String descricao;

	@Column(name = "gerado_em", nullable = false, updatable = false)
	private Instant geradoEm;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "cliente_id")
	private Cliente cliente;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "contrato_id")
	private Contrato contrato;

	public Insight() {
	}

	protected Insight(String tipo) {
		this.tipo = tipo;
	}

	@PrePersist
	void aoGerar() {
		if (geradoEm == null) {
			geradoEm = Instant.now();
		}
		if (descricao == null) {
			descricao = gerarResumo();
		}
	}

	public abstract String gerarResumo();

	public abstract String getTitulo();

	public String getOrigem() {
		return "RESUMO";
	}

	public Long getId() {
		return id;
	}

	public void setId(Long id) {
		this.id = id;
	}

	public String getTipo() {
		return tipo;
	}

	public void setTipo(String tipo) {
		this.tipo = tipo;
	}

	public String getDescricao() {
		return descricao;
	}

	public void setDescricao(String descricao) {
		this.descricao = descricao;
	}

	public Instant getGeradoEm() {
		return geradoEm;
	}

	public void setGeradoEm(Instant geradoEm) {
		this.geradoEm = geradoEm;
	}

	public Cliente getCliente() {
		return cliente;
	}

	public void setCliente(Cliente cliente) {
		this.cliente = cliente;
	}

	public Contrato getContrato() {
		return contrato;
	}

	public void setContrato(Contrato contrato) {
		this.contrato = contrato;
	}

}
