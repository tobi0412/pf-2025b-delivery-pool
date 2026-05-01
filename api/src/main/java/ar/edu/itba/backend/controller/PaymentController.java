package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.CashCollectedDTO;
import ar.edu.itba.backend.dto.CashSettlementDTO;
import ar.edu.itba.backend.dto.PaymentDTO;
import ar.edu.itba.backend.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @GetMapping
    public ResponseEntity<List<PaymentDTO>> list(@RequestParam(required = false) Long riderId) {
        return ResponseEntity.ok(paymentService.listPayments(riderId));
    }

    @PostMapping("/cash-settlement")
    public ResponseEntity<Void> cashSettlement(@Valid @RequestBody CashSettlementDTO body) {
        paymentService.settleCash(body);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/cash-collected")
    public ResponseEntity<Void> cashCollected(@Valid @RequestBody CashCollectedDTO body) {
        try {
            paymentService.recordCashIfDelivered(body.orderId());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
        return ResponseEntity.noContent().build();
    }
}
