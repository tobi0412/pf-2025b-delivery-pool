package com.deliverypool.infrastructure.config;

import com.deliverypool.infrastructure.persistence.entity.ComercioJpaEntity;
import com.deliverypool.infrastructure.persistence.repository.ComercioJpaRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Inicializador de datos - Inserta datos iniciales al iniciar la aplicación
 */
@Configuration
public class DataInitializer {

    private static final Logger logger = LoggerFactory.getLogger(DataInitializer.class);

    @Bean
    ApplicationRunner initData(ComercioJpaRepository comercioRepository) {
        return args -> {
            // Verificar si ya existen comercios
            if (comercioRepository.count() == 0) {
                logger.info("Inicializando datos de comercios...");

                // Crear Pizza Express
                ComercioJpaEntity pizzaExpress = new ComercioJpaEntity();
                pizzaExpress.setNombre("Pizza Express");
                pizzaExpress.setDireccion("Av. Corrientes 1234");
                pizzaExpress.setTelefono("+54 11 1234-5678");
                pizzaExpress.setEmail("pizza@express.com");
                pizzaExpress.setActivo(true);
                comercioRepository.save(pizzaExpress);

                // Crear Burger House
                ComercioJpaEntity burgerHouse = new ComercioJpaEntity();
                burgerHouse.setNombre("Burger House");
                burgerHouse.setDireccion("Av. Santa Fe 5678");
                burgerHouse.setTelefono("+54 11 9876-5432");
                burgerHouse.setEmail("contacto@burgerhouse.com");
                burgerHouse.setActivo(true);
                comercioRepository.save(burgerHouse);

                logger.info("Datos de comercios inicializados correctamente");
            } else {
                logger.info("Los comercios ya existen, omitiendo inicialización");
            }
        };
    }
}

