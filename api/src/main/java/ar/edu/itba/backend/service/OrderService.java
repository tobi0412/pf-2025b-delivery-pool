package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class OrderService {

    public List<Order> getOrders(OrderStatus status, Long businessId, Long riderId){
        return List.of();
    }

    public Order createOrder(OrderCreateDTO order){
        var created = new Order(
            order.businessId(),
            order.description(),
            order.destinationAddress(),
            OrderStatus.PENDING,
            null,
            null,
            order.amount(),
            LocalDateTime.now(),
            LocalDateTime.now(),
            LocalDateTime.now(),
            ""
        );

        return created;
    }

    public List<Order> getPendingOrders(){
        return List.of();
    }

    public Order getOrder(long id){
        return new Order(
            id,
            "",
            "",
            OrderStatus.PENDING,
            null,
            null,
            BigDecimal.ONE,
            LocalDateTime.now(),
            LocalDateTime.now(),
            LocalDateTime.now(),
            ""
        );
    }

    public Order setStatus(long id, OrderStatus status){
        return new Order(
             id,
            "",
            "",
             status,
            null,
            null,
            BigDecimal.ONE,
            LocalDateTime.now(),
            LocalDateTime.now(),
            LocalDateTime.now(),
            ""
        );
    }
}
