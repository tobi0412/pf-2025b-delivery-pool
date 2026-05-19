package ar.edu.itba.backend.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "orders")
public class Order {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String description;

    @Column(name="destination_address")
    private String destinationAddress;

    /** Coordenadas del punto elegido en geocoder (evita ambigüedad al re-geocodificar solo texto). */
    @Column(name = "destination_latitude")
    private Double destinationLatitude;

    @Column(name = "destination_longitude")
    private Double destinationLongitude;

    @Enumerated(EnumType.STRING)
    private OrderStatus status;

    @ManyToOne
    @JoinColumn(name = "business_id", referencedColumnName = "id")
    private Business business;

    @ManyToOne
    @JoinColumn(name = "rider_id", referencedColumnName = "id")
    private Rider rider;

    private BigDecimal amount;
    private LocalDateTime creationDate;
    private LocalDateTime assignedDate;
    private LocalDateTime deliveredDate;

    private String notes;

    @Column(name="client_phone")
    private String clientPhone;

    @Column(name="estimated_ready_time")
    private LocalDateTime estimatedReadyTime;

    @Column(name="payment_method")
    private String paymentMethod;

    @Column(name = "picked_up_date")
    private LocalDateTime pickedUpDate;

    @Column(name = "cancelled_date")
    private LocalDateTime cancelledDate;

    /** true si el geocode al crear falló; excluido de planning hasta retry (spec 005). */
    @Column(name = "geocode_failed")
    private Boolean geocodeFailed;

    public Order(){
    }

    public Order(Long id, String description, String destinationAddress, OrderStatus status, Business business, Rider rider, BigDecimal amount, LocalDateTime creationDate, LocalDateTime assignedDate, LocalDateTime deliveredDate, String notes, String clientPhone, LocalDateTime estimatedReadyTime, String paymentMethod) {
        this.id = id;
        this.description = description;
        this.destinationAddress = destinationAddress;
        this.status = status;
        this.business = business;
        this.rider = rider;
        this.amount = amount;
        this.creationDate = creationDate;
        this.assignedDate = assignedDate;
        this.deliveredDate = deliveredDate;
        this.notes = notes;
        this.clientPhone = clientPhone;
        this.estimatedReadyTime = estimatedReadyTime;
        this.paymentMethod = paymentMethod;
    }


    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getDestinationAddress() {
        return destinationAddress;
    }

    public void setDestinationAddress(String destinationAddress) {
        this.destinationAddress = destinationAddress;
    }

    public Double getDestinationLatitude() {
        return destinationLatitude;
    }

    public void setDestinationLatitude(Double destinationLatitude) {
        this.destinationLatitude = destinationLatitude;
    }

    public Double getDestinationLongitude() {
        return destinationLongitude;
    }

    public void setDestinationLongitude(Double destinationLongitude) {
        this.destinationLongitude = destinationLongitude;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public void setStatus(OrderStatus status) {
        this.status = status;
    }

    public Business getBusiness() {
        return business;
    }

    public void setBusiness(Business business) {
        this.business = business;
    }

    public Rider getRider() {
        return rider;
    }

    public void setRider(Rider rider) {
        this.rider = rider;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public LocalDateTime getCreationDate() {
        return creationDate;
    }

    public void setCreationDate(LocalDateTime creationDate) {
        this.creationDate = creationDate;
    }

    public LocalDateTime getAssignedDate() {
        return assignedDate;
    }

    public void setAssignedDate(LocalDateTime assignedDate) {
        this.assignedDate = assignedDate;
    }

    public LocalDateTime getDeliveredDate() {
        return deliveredDate;
    }

    public void setDeliveredDate(LocalDateTime deliveredDate) {
        this.deliveredDate = deliveredDate;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public String getClientPhone() {
        return clientPhone;
    }

    public void setClientPhone(String clientPhone) {
        this.clientPhone = clientPhone;
    }

    public LocalDateTime getEstimatedReadyTime() {
        return estimatedReadyTime;
    }

    public void setEstimatedReadyTime(LocalDateTime estimatedReadyTime) {
        this.estimatedReadyTime = estimatedReadyTime;
    }

    public String getPaymentMethod() {
        return paymentMethod;
    }

    public void setPaymentMethod(String paymentMethod) {
        this.paymentMethod = paymentMethod;
    }

    public LocalDateTime getPickedUpDate() {
        return pickedUpDate;
    }

    public void setPickedUpDate(LocalDateTime pickedUpDate) {
        this.pickedUpDate = pickedUpDate;
    }

    public LocalDateTime getCancelledDate() {
        return cancelledDate;
    }

    public void setCancelledDate(LocalDateTime cancelledDate) {
        this.cancelledDate = cancelledDate;
    }

    public Boolean getGeocodeFailed() {
        return geocodeFailed;
    }

    public void setGeocodeFailed(Boolean geocodeFailed) {
        this.geocodeFailed = geocodeFailed;
    }
}
