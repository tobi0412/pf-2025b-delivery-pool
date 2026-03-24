package ar.edu.itba.backend.service;

import ar.edu.itba.backend.dto.OrderCreateDTO;
import ar.edu.itba.backend.dto.OrderDTO;
import ar.edu.itba.backend.exception.NotFoundException;
import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.mapper.OrderDTOMapper;
import ar.edu.itba.backend.persistence.BusinessJpaDao;
import ar.edu.itba.backend.persistence.OrderJpaDao;
import ar.edu.itba.backend.persistence.RiderJpaDao;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import jakarta.transaction.Transactional;
import java.time.LocalDateTime;
import java.util.List;

@Transactional
@Service
public class OrderService {

    private final OrderJpaDao orderDao;
    private final BusinessJpaDao businessJpaDao;
    private final RiderJpaDao riderJpaDao;
    private final SimpMessagingTemplate messagingTemplate;

    @Autowired
    public OrderService(OrderJpaDao orderDao, BusinessJpaDao businessJpaDao, RiderJpaDao riderJpaDao, SimpMessagingTemplate messagingTemplate) {
        this.orderDao = orderDao;
        this.businessJpaDao = businessJpaDao;
        this.riderJpaDao = riderJpaDao;
        this.messagingTemplate = messagingTemplate;
    }

    public List<Order> getOrders(OrderStatus status, Long businessId, Long riderId){
        return orderDao.findAll(status, businessId, riderId, 0, 100);
    }

    @Transactional
    public Order createOrder(OrderCreateDTO orderDTO){
        // Validación de negocio: verificar que el Business existe
        Business business = businessJpaDao.findById(orderDTO.businessId())
            .orElseThrow(() -> new NotFoundException("No se encontró un negocio con ID: " + orderDTO.businessId()));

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
        order.setClientPhone(orderDTO.clientPhone());
        order.setEstimatedReadyTime(orderDTO.estimatedReadyTime());
        order.setPaymentMethod(orderDTO.paymentMethod());

        Order created = orderDao.create(order);
        
        // Notificar a los clientes WebSocket sobre el nuevo pedido
        OrderDTO createdOrderDTO = OrderDTOMapper.map(created);
        messagingTemplate.convertAndSend("/topic/pedidos", createdOrderDTO);
        
        return created;
    }

    public List<Order> getPendingOrders(){
        return orderDao.findByStatus(OrderStatus.PENDING);
    }

    public Order getOrder(long id){
        return orderDao.findById(id)
            .orElseThrow(NotFoundException::new);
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

        // Notificar a los clientes WebSocket sobre la actualización del pedido
        OrderDTO orderDTO = OrderDTOMapper.map(order);
        messagingTemplate.convertAndSend("/topic/pedidos", orderDTO);

        return order;
    }

    @Transactional
    public Order assignRider(long orderId, long riderId){
        Order order = getOrder(orderId);
        if (order.getStatus() != OrderStatus.PENDING) {
            throw new IllegalArgumentException("Solo se pueden asignar riders a pedidos PENDING");
        }

        Rider rider = riderJpaDao.findById(riderId)
            .orElseThrow(() -> new NotFoundException("No se encontró un rider con ID: " + riderId));

        if (!rider.getAvailable() || !rider.getActive()) {
            throw new IllegalArgumentException("El rider no está disponible o activo");
        }

        order.setRider(rider);
        order.setStatus(OrderStatus.ASSIGNED);
        order.setAssignedDate(LocalDateTime.now());

        // Notificar a los clientes WebSocket sobre la asignación
        OrderDTO orderDTO = OrderDTOMapper.map(order);
        messagingTemplate.convertAndSend("/topic/pedidos", orderDTO);

        return order;
    }
}
