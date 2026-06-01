package ar.edu.itba.backend.model;

import jakarta.persistence.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

@Entity
@Table(
    name = "pool_shift_slot_exceptions",
    uniqueConstraints = @UniqueConstraint(name = "uk_shift_slot_exception", columnNames = { "slot_id", "service_date" })
)
public class PoolShiftSlotException {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "slot_id", nullable = false)
    private PoolShiftSlot slot;

    @Column(name = "service_date", nullable = false)
    private LocalDate serviceDate;

    @Column(nullable = false)
    private Boolean cancelled;

    @Column(name = "start_time")
    private LocalTime startTime;

    @Column(name = "end_time")
    private LocalTime endTime;

    @Column(length = 64)
    private String label;

    @Column(name = "max_motorcycles")
    private Integer maxMotorcycles;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
        if (cancelled == null) cancelled = false;
    }

    public Long getId() { return id; }
    public PoolShiftSlot getSlot() { return slot; }
    public void setSlot(PoolShiftSlot slot) { this.slot = slot; }
    public LocalDate getServiceDate() { return serviceDate; }
    public void setServiceDate(LocalDate serviceDate) { this.serviceDate = serviceDate; }
    public Boolean getCancelled() { return cancelled; }
    public void setCancelled(Boolean cancelled) { this.cancelled = cancelled; }
    public LocalTime getStartTime() { return startTime; }
    public void setStartTime(LocalTime startTime) { this.startTime = startTime; }
    public LocalTime getEndTime() { return endTime; }
    public void setEndTime(LocalTime endTime) { this.endTime = endTime; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public Integer getMaxMotorcycles() { return maxMotorcycles; }
    public void setMaxMotorcycles(Integer maxMotorcycles) { this.maxMotorcycles = maxMotorcycles; }
}
