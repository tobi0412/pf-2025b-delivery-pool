package ar.edu.itba.backend.service;

import ar.edu.itba.backend.model.Order;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class OrderService {

    public List<Order> getOrders(String status, Long businessId, Long riderId){
        return List.of();
    }


}
