package ar.edu.itba.backend.planning;

import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.planning.config.PlanningProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PlanningPrefetchSelectorTest {

    private OrderJpaDao orderDao;
    private PlanningProperties props;
    private PlanningPrefetchSelector selector;

    @BeforeEach
    void setUp() {
        orderDao = mock(OrderJpaDao.class);
        props = new PlanningProperties();
        props.setPlannerPrefetchBurstMax(20);
        props.setPrefetchUrgentSlots(2);
        props.setPrefetchStarvationSlots(2);
        props.setStarvationMinutes(45);
        selector = new PlanningPrefetchSelector(orderDao, props);
    }

    @Test
    void includesOverdueReadyEvenIfNotInFifoHead() {
        LocalDateTime now = LocalDateTime.of(2026, 5, 15, 14, 0);
        Order young = order(1L, now.minusMinutes(5), now.plusHours(2));
        Order overdue = order(2L, now.minusMinutes(120), now.minusMinutes(30));
        List<Order> scanned = List.of(young, overdue);

        when(orderDao.countReadyByPoolId(9L)).thenReturn(2L);
        when(orderDao.findReadyByPoolId(eq(9L), anyInt())).thenReturn(scanned);

        List<Order> result = selector.selectReadyOrders(9L, 2, now);

        assertEquals(2, result.size());
        assertTrue(result.stream().anyMatch(o -> o.getId() == 2L));
    }

    @Test
    void respectsFetchLimitAndSortsByCreationDate() {
        LocalDateTime now = LocalDateTime.of(2026, 5, 15, 14, 0);
        List<Order> scanned = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            scanned.add(order(i + 1L, now.minusMinutes(100 - i), null));
        }
        when(orderDao.countReadyByPoolId(1L)).thenReturn(10L);
        when(orderDao.findReadyByPoolId(eq(1L), anyInt())).thenReturn(scanned);

        List<Order> result = selector.selectReadyOrders(1L, 3, now);

        assertEquals(3, result.size());
        assertTrue(result.get(0).getCreationDate().isBefore(result.get(1).getCreationDate())
            || result.get(0).getCreationDate().equals(result.get(1).getCreationDate()));
    }

    @Test
    void returnsEmptyWhenFetchLimitZero() {
        assertTrue(selector.selectReadyOrders(1L, 0, LocalDateTime.now()).isEmpty());
    }

    private static Order order(long id, LocalDateTime created, LocalDateTime ready) {
        Order o = new Order();
        o.setId(id);
        o.setCreationDate(created);
        o.setEstimatedReadyTime(ready);
        return o;
    }
}
