package ar.edu.itba.backend.controller;

import ar.edu.itba.backend.dto.CashCollectedDTO;
import ar.edu.itba.backend.dto.CashSettlementDTO;
import ar.edu.itba.backend.dto.CashSettlementRejectDTO;
import ar.edu.itba.backend.dto.CashSettlementResponse;
import ar.edu.itba.backend.dto.PaymentDTO;
import ar.edu.itba.backend.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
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
    public ResponseEntity<CashSettlementResponse> cashSettlement(
        @Valid @RequestBody CashSettlementDTO body,
        Authentication authentication
    ) {
        try {
            return ResponseEntity.status(HttpStatus.CREATED)
                .body(paymentService.requestCashSettlement(body, authentication));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
    }

    @GetMapping("/cash-settlements/pending")
    public ResponseEntity<List<CashSettlementResponse>> listPendingForBusiness(Authentication authentication) {
        return ResponseEntity.ok(paymentService.listPendingForBusiness(authentication));
    }

    @PostMapping("/cash-settlements/{id}/confirm")
    public ResponseEntity<CashSettlementResponse> confirmCashSettlement(
        @PathVariable long id,
        Authentication authentication
    ) {
        try {
            return ResponseEntity.ok(paymentService.confirmCashSettlement(id, authentication));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
    }

    @PostMapping("/cash-settlements/{id}/reject")
    public ResponseEntity<CashSettlementResponse> rejectCashSettlement(
        @PathVariable long id,
        @RequestBody(required = false) CashSettlementRejectDTO body,
        Authentication authentication
    ) {
        try {
            String reason = body != null ? body.reason() : null;
            return ResponseEntity.ok(paymentService.rejectCashSettlement(id, reason, authentication));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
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
