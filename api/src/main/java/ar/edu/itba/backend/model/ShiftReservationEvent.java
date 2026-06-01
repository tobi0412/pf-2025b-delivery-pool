package ar.edu.itba.backend.model;

import jakarta.persistence.*;

import java.time.LocalDate;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.LocalTime;

@Entity
@Table(name = "shift_reservation_events")
public class ShiftReservationEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "rider_id", nullable = false)
    private Rider rider;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "slot_id")
    private PoolShiftSlot slot;

    @Column(name = "pool_id", nullable = false)
    private Long poolId;

    @Column(name = "service_date", nullable = false)
    private LocalDate serviceDate;

    @Column(name = "reservation_id")
    private Long reservationId;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 16)
    private ShiftReservationEventType eventType;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Column(name = "scheduled_start_time", nullable = false)
    private LocalTime scheduledStartTime;

    @Column(name = "scheduled_end_time", nullable = false)
    private LocalTime scheduledEndTime;

    @Column(name = "scheduled_label", length = 64)
    private String scheduledLabel;

    @Column(name = "presence_started_at")
    private Instant presenceStartedAt;

    @Column(name = "presence_ended_at")
    private Instant presenceEndedAt;

    @Column(name = "metadata_json", columnDefinition = "TEXT")
    private String metadataJson;

    @PrePersist
    void onCreate() {
        if (occurredAt == null) {
            occurredAt = Instant.now();
        }
        if (slot != null) {
            if (poolId == null && slot.getPool() != null) poolId = slot.getPool().getId();
            if (scheduledStartTime == null) scheduledStartTime = slot.getStartTime();
            if (scheduledEndTime == null) scheduledEndTime = slot.getEndTime();
            if (scheduledLabel == null) scheduledLabel = slot.getLabel();
        }
        if (eventType == ShiftReservationEventType.COMPLETED
            && serviceDate != null
            && scheduledStartTime != null
            && scheduledEndTime != null) {
            LocalDateTime start = LocalDateTime.of(serviceDate, scheduledStartTime);
            LocalDateTime end = LocalDateTime.of(serviceDate, scheduledEndTime);
            if (!scheduledEndTime.isAfter(scheduledStartTime)) end = end.plusDays(1);
            if (presenceStartedAt == null) {
                presenceStartedAt = ar.edu.itba.backend.shifts.PoolLocalClock.toInstant(start);
            }
            if (presenceEndedAt == null) {
                presenceEndedAt = ar.edu.itba.backend.shifts.PoolLocalClock.toInstant(end);
            }
        }
    }

    public Long getId() {
        return id;
    }

    public Rider getRider() {
        return rider;
    }

    public void setRider(Rider rider) {
        this.rider = rider;
    }

    public PoolShiftSlot getSlot() {
        return slot;
    }

    public void setSlot(PoolShiftSlot slot) {
        this.slot = slot;
    }

    public Long getPoolId() {
        return poolId;
    }

    public void setPoolId(Long poolId) {
        this.poolId = poolId;
    }

    public LocalDate getServiceDate() {
        return serviceDate;
    }

    public void setServiceDate(LocalDate serviceDate) {
        this.serviceDate = serviceDate;
    }

    public Long getReservationId() {
        return reservationId;
    }

    public void setReservationId(Long reservationId) {
        this.reservationId = reservationId;
    }

    public ShiftReservationEventType getEventType() {
        return eventType;
    }

    public void setEventType(ShiftReservationEventType eventType) {
        this.eventType = eventType;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }

    public void setOccurredAt(Instant occurredAt) {
        this.occurredAt = occurredAt;
    }

    public void setOccurredAt(LocalDateTime occurredAt) {
        this.occurredAt = ar.edu.itba.backend.shifts.PoolLocalClock.toInstant(occurredAt);
    }

    public LocalTime getScheduledStartTime() {
        return scheduledStartTime;
    }

    public void setScheduledStartTime(LocalTime scheduledStartTime) {
        this.scheduledStartTime = scheduledStartTime;
    }

    public LocalTime getScheduledEndTime() {
        return scheduledEndTime;
    }

    public void setScheduledEndTime(LocalTime scheduledEndTime) {
        this.scheduledEndTime = scheduledEndTime;
    }

    public String getScheduledLabel() {
        return scheduledLabel;
    }

    public void setScheduledLabel(String scheduledLabel) {
        this.scheduledLabel = scheduledLabel;
    }

    public Instant getPresenceStartedAt() {
        return presenceStartedAt;
    }

    public void setPresenceStartedAt(Instant presenceStartedAt) {
        this.presenceStartedAt = presenceStartedAt;
    }

    public Instant getPresenceEndedAt() {
        return presenceEndedAt;
    }

    public void setPresenceEndedAt(Instant presenceEndedAt) {
        this.presenceEndedAt = presenceEndedAt;
    }

    public String getMetadataJson() {
        return metadataJson;
    }

    public void setMetadataJson(String metadataJson) {
        this.metadataJson = metadataJson;
    }
}
