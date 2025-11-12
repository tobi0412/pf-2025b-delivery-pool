package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.OrderDTO;
import ar.edu.itba.backend.model.Order;

public class OrderDTOMapper {

    public static OrderDTO map(Order order){
        return new OrderDTO();
    }
}
