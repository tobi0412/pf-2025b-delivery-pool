package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.OrderDTO;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.mapper.OrderDTOMapper;
import ar.edu.itba.backend.service.OrderService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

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
        @RequestParam(required = false) String status,
        @RequestParam(required = false) Long businessId,
        @RequestParam(required = false) Long riderId
    ){
        List<Order> orders = orderService.getOrders(status, businessId, riderId);

        List<OrderDTO> response = orders.stream()
            .map(OrderDTOMapper::map)
            .toList();
        return ResponseEntity.ok(response);
    }

//    @PostMapping
//    public ResponseEntity<OrderDTO> createOrder(
//        @RequestBody OrderCreateDTO order
//    ) {
//
//    }
//
//    @GetMapping("/pending")
//    public ResponseEntity<List<OrderDTO>> getPendingOrders() {
//
//    }
//
//
//    @GetMapping("/{id}")
//    public ResponseEntity<OrderDTO> getOrder(
//        @PathVariable Long id
//    ) {
//
//    }
//
//    @PatchMapping("{id}/status")
//    public ResponseEntity<OrderDTO> setStatus(
//        @PathVariable Long id,
//        @RequestBody String status
//    ){
//
//
//    }

}
