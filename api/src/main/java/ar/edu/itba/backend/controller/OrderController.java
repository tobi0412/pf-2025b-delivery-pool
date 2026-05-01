package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.dto.OrderDTO;
import ar.edu.itba.backend.dto.OrderStatusPatchDTO;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.mapper.OrderDTOMapper;
import ar.edu.itba.backend.security.AuthUserIds;
import ar.edu.itba.backend.service.BusinessService;
import ar.edu.itba.backend.service.OrderService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;
    private final BusinessService businessService;

    @Autowired
    public OrderController(OrderService orderService, BusinessService businessService) {
        this.orderService = orderService;
        this.businessService = businessService;
    }

    @GetMapping
    public ResponseEntity<List<OrderDTO>> getOrders(
        @RequestParam(required = false) OrderStatus status,
        @RequestParam(required = false) Long businessId,
        @RequestParam(required = false) Long riderId,
        Authentication authentication
    ) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        var filter = businessService.orderAccessFilter(sub);
        List<Order> orders = orderService.getOrders(status, businessId, riderId, filter);

        List<OrderDTO> response = orders.stream()
            .map(OrderDTOMapper::map)
            .toList();
        return ResponseEntity.ok(response);
    }

    @PostMapping
    public ResponseEntity<OrderDTO> createOrder(
        @Valid @RequestBody OrderCreateDTO order,
        Authentication authentication
    ) {
        var created = orderService.createOrder(order, AuthUserIds.jwtSubject(authentication));

        return ResponseEntity.ok(
            OrderDTOMapper.map(created)
        );
    }

    @GetMapping("/pending")
    public ResponseEntity<List<OrderDTO>> getPendingOrders(Authentication authentication) {
        Optional<String> sub = AuthUserIds.jwtSubject(authentication);
        var filter = businessService.orderAccessFilter(sub);
        var pending = orderService.getPendingOrders(filter);

        var response = pending.stream()
            .map(OrderDTOMapper::map)
            .toList();
        return ResponseEntity.ok(response);
    }


    @GetMapping("/{id}")
    public ResponseEntity<OrderDTO> getOrder(
        @PathVariable long id,
        Authentication authentication
    ) {
        var order = orderService.getOrder(id, AuthUserIds.jwtSubject(authentication));

        return ResponseEntity.ok(
            OrderDTOMapper.map(order)
        );
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<OrderDTO> setStatus(
        @PathVariable Long id,
        @Valid @RequestBody OrderStatusPatchDTO body,
        Authentication authentication
    ) {
        var patched = orderService.setStatus(id, body.status(), AuthUserIds.jwtSubject(authentication));

        return ResponseEntity.ok(
            OrderDTOMapper.map(patched)
        );
    }

    @PostMapping("/{id}/assign/{riderId}")
    public ResponseEntity<OrderDTO> assignRider(
        @PathVariable Long id,
        @PathVariable Long riderId,
        Authentication authentication
    ) {
        var assigned = orderService.assignRider(id, riderId, AuthUserIds.jwtSubject(authentication));

        return ResponseEntity.ok(
            OrderDTOMapper.map(assigned)
        );
    }

}
