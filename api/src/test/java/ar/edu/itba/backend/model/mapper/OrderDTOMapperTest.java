package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.model.Business;
import ar.edu.itba.backend.model.IncidentCode;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderIncident;
import ar.edu.itba.backend.model.OrderStatus;
import ar.edu.itba.backend.model.Pool;
import ar.edu.itba.backend.model.Rider;
import ar.edu.itba.backend.model.VehicleType;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

class OrderDTOMapperTest {

    @Test
    void map_includesBusinessRiderAndOrderFields() {
        Pool pool = new Pool();
        pool.setId(10L);
        pool.setCenterLatitude(-34.6);
        pool.setCenterLongitude(-58.38);
        pool.setOperationRadiusMeters(5000);

        Business business = new Business("Café", "cafe@test.local", "111", "Av 1");
        business.setId(20L);
        business.setPool(pool);
        business.setLatitude(-34.61);
        business.setLongitude(-58.39);

        Rider rider = new Rider();
        rider.setId(30L);
        rider.setFirstName("Ana");
        rider.setSurname("Rider");
        rider.setPhone("222");

        Order order = new Order();
        order.setId(40L);
        order.setDescription("Pedido test");
        order.setDestinationAddress("Destino 1");
        order.setDestinationLatitude(-34.62);
        order.setDestinationLongitude(-58.40);
        order.setStatus(OrderStatus.READY);
        order.setBusiness(business);
        order.setRider(rider);
        order.setAmount(new BigDecimal("1500"));
        order.setCreationDate(LocalDateTime.of(2026, 5, 10, 12, 0));
        order.setNotes("Sin picante");
        order.setClientPhone("333");
        order.setPaymentMethod("CASH");
        order.setGeocodeFailed(false);

        var dto = OrderDTOMapper.map(order);

        assertEquals(40L, dto.id());
        assertEquals("Pedido test", dto.description());
        assertEquals(OrderStatus.READY, dto.status());
        assertNotNull(dto.business());
        assertEquals(20L, dto.business().id());
        assertNotNull(dto.rider());
        assertEquals(30L, dto.rider().id());
        assertEquals("Ana Rider", dto.rider().name());
        assertEquals(0, new BigDecimal("1500").compareTo(dto.amount()));
    }

    @Test
    void map_allowsNullRider() {
        Business business = new Business("Solo", "solo@test.local", "111", "Av 2");
        business.setId(1L);

        Order order = new Order();
        order.setId(2L);
        order.setDescription("Sin rider");
        order.setDestinationAddress("Dest");
        order.setStatus(OrderStatus.PENDING);
        order.setBusiness(business);
        order.setAmount(BigDecimal.TEN);
        order.setCreationDate(LocalDateTime.now());
        order.setNotes("");
        order.setClientPhone("1");
        order.setPaymentMethod("CARD");

        var dto = OrderDTOMapper.map(order);
        assertNull(dto.rider());
        assertEquals("Solo", dto.business().name());
    }

    @Test
    void map_includesIncidentFieldsWhenProvided() {
        Business business = new Business("Café", "cafe@test.local", "111", "Av 1");
        business.setId(1L);

        Order order = new Order();
        order.setId(2L);
        order.setDescription("Cancelado");
        order.setDestinationAddress("Dest");
        order.setStatus(OrderStatus.CANCELLED);
        order.setBusiness(business);
        order.setAmount(BigDecimal.TEN);
        order.setCreationDate(LocalDateTime.now());
        order.setNotes("");
        order.setClientPhone("1");
        order.setPaymentMethod("CASH");

        OrderIncident incident = new OrderIncident();
        incident.setCode(IncidentCode.CLIENT_ABSENT);
        incident.setNotes("Cliente no atiende");

        var dto = OrderDTOMapper.map(order, incident);

        assertEquals("CLIENT_ABSENT", dto.incidentCode());
        assertEquals("Cliente ausente", dto.incidentLabel());
        assertEquals("Cliente no atiende", dto.incidentNotes());
    }
}
