package ar.edu.itba.backend.model.mapper;

import ar.edu.itba.backend.dto.BusinessDTO;
import ar.edu.itba.backend.dto.OrderDTO;
import ar.edu.itba.backend.model.Order;
import ar.edu.itba.backend.model.OrderIncident;
import ar.edu.itba.backend.time.EstimatedReadyTimeUtc;
import ar.edu.itba.backend.util.DisplayNames;

public class OrderDTOMapper {

    public static OrderDTO map(Order order) {
        return map(order, null);
    }

    public static OrderDTO map(Order order, OrderIncident incident) {
        // Mapear Business usando BusinessDTOMapper
        BusinessDTO businessDTO = BusinessDTOMapper.map(order.getBusiness());
        
        // Mapear Rider (puede ser null)
        OrderDTO.RiderDTO riderDTO = null;
        if (order.getRider() != null) {
            String riderName = DisplayNames.rider(order.getRider());
            riderDTO = new OrderDTO.RiderDTO(
                order.getRider().getId(),
                riderName,
                order.getRider().getPhone()
            );
        }
        
        return new OrderDTO(
            order.getId(),
            order.getDescription(),
            order.getDestinationAddress(),
            order.getDestinationLatitude(),
            order.getDestinationLongitude(),
            order.getStatus(),
            businessDTO,
            riderDTO,
            order.getAmount(),
            order.getCreationDate(),
            order.getNotes(),
            order.getClientPhone(),
            EstimatedReadyTimeUtc.toInstant(order.getEstimatedReadyTime()),
            order.getPaymentMethod(),
            order.getGeocodeFailed(),
            incident != null ? incident.getCode().name() : null,
            incident != null ? incident.getCode().displayName() : null,
            incident != null ? incident.getNotes() : null,
            order.isReturnRequired(),
            order.getReturnConfirmedAt(),
            order.getAddressCorrectionDeadlineAt(),
            order.getMerchantRemediationDeadlineAt(),
            order.getMerchantClosedConfirmDeadlineAt(),
            order.getReturnMarkedAtMerchantAt()
        );
    }
}
