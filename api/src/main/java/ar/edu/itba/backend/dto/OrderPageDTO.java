package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record OrderPageDTO(
    @JsonProperty("content") List<OrderDTO> content,
    @JsonProperty("total_elements") long totalElements,
    @JsonProperty("page") int page,
    @JsonProperty("size") int size,
    @JsonProperty("total_pages") int totalPages
) {}
