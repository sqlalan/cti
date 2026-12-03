package br.com.cti.insights.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(Etl etl, Admin admin) {

	public record Etl(String url, String key) {
	}

	public record Admin(String email, String senha) {
	}

}
