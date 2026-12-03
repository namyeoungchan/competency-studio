package com.moco.dashboard.config;

import com.zaxxer.hikari.HikariDataSource;
import java.net.URI;
import java.time.Clock;
import javax.sql.DataSource;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

@Configuration
public class AppConfig {

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    /** Render Postgres가 주는 DATABASE_URL(postgresql://user:pass@host:port/db)을 JDBC 설정으로 바꾼다. */
    @Bean
    @ConditionalOnProperty(name = "DATABASE_URL")
    DataSource renderDataSource(Environment env) {
        URI uri = URI.create(env.getRequiredProperty("DATABASE_URL"));
        String[] user = uri.getUserInfo().split(":", 2);
        HikariDataSource ds = new HikariDataSource();
        ds.setJdbcUrl("jdbc:postgresql://" + uri.getHost() + ":" + (uri.getPort() > 0 ? uri.getPort() : 5432) + uri.getPath()
                + (uri.getHost().contains(".") ? "?sslmode=require" : ""));
        ds.setUsername(user[0]);
        ds.setPassword(user.length > 1 ? user[1] : "");
        ds.setMaximumPoolSize(5);
        return ds;
    }
}
