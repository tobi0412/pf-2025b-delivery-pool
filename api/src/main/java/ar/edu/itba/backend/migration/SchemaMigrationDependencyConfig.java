package ar.edu.itba.backend.migration;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Arrays;
import java.util.stream.Stream;

/** Fuerza el bootstrap SQL antes de la validación JPA cuando el runner está habilitado. */
@Configuration
public class SchemaMigrationDependencyConfig {

    @Bean
    static BeanFactoryPostProcessor schemaMigrationBeforeJpa() {
        return beanFactory -> {
            if (!beanFactory.containsBeanDefinition("entityManagerFactory")
                || !beanFactory.containsBeanDefinition("schemaMigrationRunner")) {
                return;
            }
            var entityManagerFactory = beanFactory.getBeanDefinition("entityManagerFactory");
            String[] current = entityManagerFactory.getDependsOn();
            entityManagerFactory.setDependsOn(
                Stream.concat(
                        current != null ? Arrays.stream(current) : Stream.empty(),
                        Stream.of("schemaMigrationRunner")
                    )
                    .distinct()
                    .toArray(String[]::new)
            );
        };
    }
}
