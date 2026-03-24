package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.dto.OrderDTO;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.mapper.OrderDTOMapper;
import ar.edu.itba.backend.service.OrderService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    @Autowired
    public OrderController(OrderService orderService){
        this.orderService = orderService;
    }

    @GetMapping
    public ResponseEntity<List<OrderDTO>> getOrders(
        @RequestParam(required = false) OrderStatus status,
        @RequestParam(required = false) Long businessId,
        @RequestParam(required = false) Long riderId
    ){
        List<Order> orders = orderService.getOrders(status, businessId, riderId);

        List<OrderDTO> response = orders.stream()
            .map(OrderDTOMapper::map)
            .toList();
        return ResponseEntity.ok(response);
    }

    @PostMapping
    public ResponseEntity<OrderDTO> createOrder(
        @Valid @RequestBody OrderCreateDTO order
    ) {
        var created = orderService.createOrder(order);

        return ResponseEntity.ok(
            OrderDTOMapper.map(created)
        );
    }

    @GetMapping("/pending")
    public ResponseEntity<List<OrderDTO>> getPendingOrders() {
        var pending = orderService.getPendingOrders();

        var response = pending.stream()
            .map(OrderDTOMapper::map)
            .toList();
        return ResponseEntity.ok(response);
    }


    @GetMapping("/{id}")
    public ResponseEntity<OrderDTO> getOrder(
        @PathVariable long id
    ) {
        var order = orderService.getOrder(id);

        return ResponseEntity.ok(
            OrderDTOMapper.map(order)
        );
    }

    @PatchMapping("{id}/status")
    public ResponseEntity<OrderDTO> setStatus(
        @PathVariable Long id,
        @RequestBody OrderStatus status
    ){
        var patched = orderService.setStatus(id, status);

        return ResponseEntity.ok(
            OrderDTOMapper.map(patched)
        );
    }

    @PostMapping("/{id}/assign/{riderId}")
    public ResponseEntity<OrderDTO> assignRider(
        @PathVariable Long id,
        @PathVariable Long riderId
    ){
        var assigned = orderService.assignRider(id, riderId);

        return ResponseEntity.ok(
            OrderDTOMapper.map(assigned)
        );
    }

}
