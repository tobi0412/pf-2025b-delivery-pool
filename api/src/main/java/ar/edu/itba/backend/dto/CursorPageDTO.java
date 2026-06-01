package ar.edu.itba.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

public record CursorPageDTO<T>(
    @JsonProperty("items") List<T> items,
    @JsonProperty("has_more") boolean hasMore,
    @JsonProperty("next_cursor") Long nextCursor
) {}
