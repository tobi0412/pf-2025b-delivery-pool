package ar.edu.itba.backend.controller.advice;

import ar.edu.itba.backend.exception.ConflictException;
import ar.edu.itba.backend.exception.NotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class GenericControllerAdviceTest {

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new TestController())
            .setControllerAdvice(new GenericControllerAdvice())
            .build();
    }

    @Test
    void notFoundException_returns404() throws Exception {
        mockMvc.perform(get("/test-advice/not-found"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.status").value(404))
            .andExpect(jsonPath("$.message").value("Recurso ausente"));
    }

    @Test
    void illegalArgumentException_returns400() throws Exception {
        mockMvc.perform(get("/test-advice/bad-request"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.status").value(400))
            .andExpect(jsonPath("$.message").value("Dato inválido"));
    }

    @Test
    void conflictException_returns409() throws Exception {
        mockMvc.perform(get("/test-advice/conflict"))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.status").value(409))
            .andExpect(jsonPath("$.message").value("Conflicto de datos"));
    }

    @Test
    void responseStatusException_returnsConfiguredStatus() throws Exception {
        mockMvc.perform(get("/test-advice/forbidden"))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.status").value(403))
            .andExpect(jsonPath("$.message").value("Sin permisos"));
    }

    @Test
    void genericException_returns500() throws Exception {
        mockMvc.perform(get("/test-advice/internal-error"))
            .andExpect(status().isInternalServerError())
            .andExpect(jsonPath("$.status").value(500))
            .andExpect(jsonPath("$.message").value("fallo inesperado"));
    }

    @RestController
    static class TestController {

        @GetMapping("/test-advice/not-found")
        void notFound() {
            throw new NotFoundException("Recurso ausente");
        }

        @GetMapping("/test-advice/bad-request")
        void badRequest() {
            throw new IllegalArgumentException("Dato inválido");
        }

        @GetMapping("/test-advice/conflict")
        void conflict() {
            throw new ConflictException("Conflicto de datos");
        }

        @GetMapping("/test-advice/forbidden")
        void forbidden() {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Sin permisos");
        }

        @GetMapping("/test-advice/internal-error")
        void internalError() {
            throw new RuntimeException("fallo inesperado");
        }
    }
}
