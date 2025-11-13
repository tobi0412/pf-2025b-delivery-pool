package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class OrderService {

    private final OrderJpaDao orderJpaDao;
    private final BusinessJpaDao businessJpaDao;

    @Autowired
    public OrderService(OrderJpaDao orderJpaDao, BusinessJpaDao businessJpaDao) {
        this.orderJpaDao = orderJpaDao;
        this.businessJpaDao = businessJpaDao;
    }

    public List<Order> getOrders(OrderStatus status, Long businessId, Long riderId){
        if (status != null || businessId != null || riderId != null) {
            return orderJpaDao.findByFilters(status, businessId, riderId);
        }
        return orderJpaDao.findAll();
    }

    @Transactional
    public Order createOrder(OrderCreateDTO orderDTO){
        // Load business
        Business business = businessJpaDao.findById(orderDTO.businessId())
            .orElseThrow(() -> new NotFoundException("Business not found with id: " + orderDTO.businessId()));

        // Create new order
        Order order = new Order();
        order.setDescription(orderDTO.description());
        order.setDestinationAddress(orderDTO.destinationAddress());
        order.setStatus(OrderStatus.PENDING);
        order.setBusiness(business);
        order.setRider(null);
        order.setAmount(orderDTO.amount());
        order.setCreationDate(LocalDateTime.now());
        order.setAssignedDate(null);
        order.setDeliveredDate(null);
        order.setNotes(orderDTO.notes() != null ? orderDTO.notes() : "");

        // Save and return
        return orderJpaDao.save(order);
    }

    public List<Order> getPendingOrders(){
        return orderJpaDao.findByStatus(OrderStatus.PENDING);
    }

    public Order getOrder(long id){
        return orderJpaDao.findById(id)
            .orElseThrow(() -> new NotFoundException("Order not found with id: " + id));
    }

    @Transactional
    public Order setStatus(long id, OrderStatus status){
        Order order = getOrder(id);
        order.setStatus(status);
        
        if (status == OrderStatus.ASSIGNED && order.getAssignedDate() == null) {
            order.setAssignedDate(LocalDateTime.now());
        } else if (status == OrderStatus.DELIVERED && order.getDeliveredDate() == null) {
            order.setDeliveredDate(LocalDateTime.now());
        }
        
        return orderJpaDao.save(order);
    }
}
