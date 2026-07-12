package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.ConfirmReturnDTO;
import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.dto.OrderDTO;
import ar.edu.itba.backend.dto.OrderPageDTO;
import ar.edu.itba.backend.dto.OrderIncidentCreateDTO;
import ar.edu.itba.backend.dto.OrderIncidentDTO;
import ar.edu.itba.backend.dto.OrderStatusPatchDTO;
import ar.edu.itba.backend.dto.PersistGeocodedCoordsDTO;
import ar.edu.itba.backend.dto.UpdateOrderDestinationDTO;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.mapper.OrderDTOMapper;
import ar.edu.itba.backend.service.AuthService;
import ar.edu.itba.backend.service.OrderIncidentService;
import ar.edu.itba.backend.service.OrderReassignService;
import ar.edu.itba.backend.service.OrderService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;
    private final AuthService authService;
    private final OrderIncidentService orderIncidentService;
    private final OrderReassignService orderReassignService;

    @Autowired
    public OrderController(
        OrderService orderService,
        AuthService authService,
        OrderIncidentService orderIncidentService,
        OrderReassignService orderReassignService
    ) {
        this.orderService = orderService;
        this.authService = authService;
        this.orderIncidentService = orderIncidentService;
        this.orderReassignService = orderReassignService;
    }

    @GetMapping
    public ResponseEntity<List<OrderDTO>> getOrders(
        @RequestParam(required = false) OrderStatus status,
        @RequestParam(required = false) Long businessId,
        @RequestParam(required = false) Long riderId,
        Authentication authentication
    ) {
        var filter = authService.buildOrderAccessFilter(authentication);
        List<Order> orders = orderService.getOrders(status, businessId, riderId, filter);

        List<OrderDTO> response = orderService.toOrderDtos(orders);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/page")
    public ResponseEntity<OrderPageDTO> getOrdersPage(
        @RequestParam(required = false) OrderStatus status,
        @RequestParam(required = false) String statuses,
        @RequestParam(required = false) Long businessId,
        @RequestParam(required = false) Long riderId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String sortBy,
        @RequestParam(required = false) String sortDir,
        Authentication authentication
    ) {
        var filter = authService.buildOrderAccessFilter(authentication);
        var statusList = OrderService.parseStatusesParam(statuses);
        return ResponseEntity.ok(
            orderService.getOrdersPage(
                status, statusList, businessId, riderId, filter, page, size, q, sortBy, sortDir
            )
        );
    }

    @PostMapping
    public ResponseEntity<OrderDTO> createOrder(
        @Valid @RequestBody OrderCreateDTO order,
        Authentication authentication
    ) {
        var created = orderService.createOrder(order, authentication);

        return ResponseEntity.ok(
            OrderDTOMapper.map(created)
        );
    }

    @GetMapping("/pending")
    public ResponseEntity<List<OrderDTO>> getPendingOrders(Authentication authentication) {
        var filter = authService.buildOrderAccessFilter(authentication);
        var pending = orderService.getPendingOrders(filter);

        var response = orderService.toOrderDtos(pending);
        return ResponseEntity.ok(response);
    }


    @GetMapping("/{id}")
    public ResponseEntity<OrderDTO> getOrder(
        @PathVariable long id,
        Authentication authentication
    ) {
        var order = orderService.getOrder(id, authentication);

        return ResponseEntity.ok(
            orderService.toOrderDto(order)
        );
    }

    @PatchMapping("/{id}/destination-coordinates")
    public ResponseEntity<OrderDTO> persistDestinationCoordinatesIfMissing(
        @PathVariable long id,
        @Valid @RequestBody PersistGeocodedCoordsDTO body,
        Authentication authentication
    ) {
        Order updated = orderService.persistDestinationCoordinatesIfMissing(
            id,
            body.latitude(),
            body.longitude(),
            authentication
        );
        return ResponseEntity.ok(OrderDTOMapper.map(updated));
    }

    @PostMapping("/{id}/mark-ready")
    public ResponseEntity<OrderDTO> markReady(
        @PathVariable long id,
        Authentication authentication
    ) {
        return ResponseEntity.ok(OrderDTOMapper.map(orderService.markReady(id, authentication)));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<OrderDTO> setStatus(
        @PathVariable Long id,
        @Valid @RequestBody OrderStatusPatchDTO body,
        Authentication authentication
    ) {
        var patched = orderService.setStatus(id, body.status(), authentication);

        return ResponseEntity.ok(
            OrderDTOMapper.map(patched)
        );
    }

    /**
     * Asignación manual. En pools con {@code app.planning.auto-assign-enabled=true} solo
     * {@code ROLE_ADMIN} puede usarla (si {@code pool-allow-admin-manual-assign=true}).
     * Comercios y riders reciben 409 — ver spec 001.
     */
    @PostMapping("/{id}/assign/{riderId}")
    public ResponseEntity<OrderDTO> assignRider(
        @PathVariable Long id,
        @PathVariable Long riderId,
        Authentication authentication
    ) {
        var assigned = orderService.assignRider(id, riderId, authentication);

        return ResponseEntity.ok(
            OrderDTOMapper.map(assigned)
        );
    }

    @PostMapping("/{id}/retry-geocode")
    public ResponseEntity<OrderDTO> retryGeocode(
        @PathVariable long id,
        Authentication authentication
    ) {
        return ResponseEntity.ok(OrderDTOMapper.map(orderService.retryGeocode(id, authentication)));
    }

    @PostMapping("/{id}/incidents")
    public ResponseEntity<OrderIncidentDTO> reportIncident(
        @PathVariable long id,
        @Valid @RequestBody OrderIncidentCreateDTO body,
        Authentication authentication
    ) {
        return ResponseEntity.ok(orderIncidentService.reportIncident(id, body, authentication));
    }

    @PostMapping("/{id}/reassign")
    public ResponseEntity<OrderDTO> reassign(
        @PathVariable long id,
        Authentication authentication
    ) {
        Order reassigned = orderReassignService.reassignOrder(id, authentication);
        return ResponseEntity.ok(OrderDTOMapper.map(reassigned));
    }

    @PostMapping("/{id}/confirm-return")
    public ResponseEntity<OrderDTO> confirmReturn(
        @PathVariable long id,
        @Valid @RequestBody(required = false) ConfirmReturnDTO body,
        Authentication authentication
    ) {
        ConfirmReturnDTO payload = body != null ? body : new ConfirmReturnDTO(null);
        Order updated = orderIncidentService.confirmReturn(id, payload, authentication);
        return ResponseEntity.ok(OrderDTOMapper.map(updated));
    }

    @PostMapping("/{id}/confirm-remediation")
    public ResponseEntity<OrderDTO> confirmRemediation(
        @PathVariable long id,
        Authentication authentication
    ) {
        Order updated = orderIncidentService.confirmRemediation(id, authentication);
        return ResponseEntity.ok(OrderDTOMapper.map(updated));
    }

    @PostMapping("/{id}/confirm-merchant-open")
    public ResponseEntity<OrderDTO> confirmMerchantOpen(
        @PathVariable long id,
        Authentication authentication
    ) {
        Order updated = orderIncidentService.confirmMerchantOpen(id, authentication);
        return ResponseEntity.ok(OrderDTOMapper.map(updated));
    }

    @PostMapping("/{id}/confirm-merchant-closed")
    public ResponseEntity<OrderDTO> confirmMerchantClosed(
        @PathVariable long id,
        Authentication authentication
    ) {
        Order updated = orderIncidentService.confirmMerchantClosed(id, authentication);
        return ResponseEntity.ok(OrderDTOMapper.map(updated));
    }

    @PostMapping("/{id}/mark-at-merchant")
    public ResponseEntity<OrderDTO> markAtMerchant(
        @PathVariable long id,
        Authentication authentication
    ) {
        Order updated = orderIncidentService.markAtMerchant(id, authentication);
        return ResponseEntity.ok(OrderDTOMapper.map(updated));
    }

    @PatchMapping("/{id}/destination")
    public ResponseEntity<OrderDTO> updateDestination(
        @PathVariable long id,
        @Valid @RequestBody UpdateOrderDestinationDTO body,
        Authentication authentication
    ) {
        Order updated = orderIncidentService.updateDestination(id, body, authentication);
        return ResponseEntity.ok(OrderDTOMapper.map(updated));
    }

}
