package ar.edu.itba.backend.dto;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

public final class CursorPages {

    private CursorPages() {}

    public static <T, R> CursorPageDTO<R> fromList(
        List<T> fetched,
        int limit,
        Function<T, Long> idExtractor,
        Function<T, R> mapper
    ) {
        boolean hasMore = fetched.size() > limit;
        List<T> pageItems = hasMore ? fetched.subList(0, limit) : fetched;
        List<R> mapped = new ArrayList<>(pageItems.size());
        for (T item : pageItems) {
            mapped.add(mapper.apply(item));
        }
        Long nextCursor = pageItems.isEmpty() ? null : idExtractor.apply(pageItems.get(pageItems.size() - 1));
        return new CursorPageDTO<>(mapped, hasMore, hasMore ? nextCursor : null);
    }
}
