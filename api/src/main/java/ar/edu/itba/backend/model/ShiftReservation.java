package ar.edu.itba.backend.model;

import ar.edu.itba.backend.shifts.PoolLocalClock;
import jakarta.persistence.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "shift_reservations",
    uniqueConstraints = @UniqueConstraint(
        name = "uk_shift_reservation",
        columnNames = { "rider_id", "slot_id" }
    )
)
public class ShiftReservation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "rider_id", nullable = false)
    private Rider rider;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "slot_id", nullable = false)
    private PoolShiftSlot slot;

    @Column(name = "service_date", nullable = false)
    private LocalDate serviceDate;

    @Column(name = "scheduled_start_time", nullable = false)
    private java.time.LocalTime scheduledStartTime;

    @Column(name = "scheduled_end_time", nullable = false)
    private java.time.LocalTime scheduledEndTime;

    @Column(name = "scheduled_label", length = 64)
    private String scheduledLabel;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ShiftReservationStatus status;

    @Column(name = "checked_in_at")
    private LocalDateTime checkedInAt;

    @Column(name = "check_in_reminder_sent_at")
    private LocalDateTime checkInReminderSentAt;

    @Column(name = "checked_out_at")
    private LocalDateTime checkedOutAt;

    @Column(name = "end_overrun_penalty_applied", nullable = false)
    private Boolean endOverrunPenaltyApplied;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        LocalDateTime now = PoolLocalClock.now(null);
        createdAt = now;
        updatedAt = now;
        if (status == null) {
            status = ShiftReservationStatus.RESERVED;
        }
        if (endOverrunPenaltyApplied == null) {
            endOverrunPenaltyApplied = false;
        }
        if (scheduledStartTime == null && slot != null) {
            scheduledStartTime = slot.getStartTime();
        }
        if (scheduledEndTime == null && slot != null) {
            scheduledEndTime = slot.getEndTime();
        }
        if (scheduledLabel == null && slot != null) {
            scheduledLabel = slot.getLabel();
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = PoolLocalClock.now(null);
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

    public LocalDate getServiceDate() {
        return serviceDate;
    }

    public void setServiceDate(LocalDate serviceDate) {
        this.serviceDate = serviceDate;
    }

    public LocalDateTime getCheckedInAt() {
        return checkedInAt;
    }

    public void setCheckedInAt(LocalDateTime checkedInAt) {
        this.checkedInAt = checkedInAt;
    }

    public java.time.LocalTime getScheduledStartTime() {
        return scheduledStartTime;
    }

    public void setScheduledStartTime(java.time.LocalTime scheduledStartTime) {
        this.scheduledStartTime = scheduledStartTime;
    }

    public java.time.LocalTime getScheduledEndTime() {
        return scheduledEndTime;
    }

    public void setScheduledEndTime(java.time.LocalTime scheduledEndTime) {
        this.scheduledEndTime = scheduledEndTime;
    }

    public String getScheduledLabel() {
        return scheduledLabel;
    }

    public void setScheduledLabel(String scheduledLabel) {
        this.scheduledLabel = scheduledLabel;
    }

    public ShiftReservationStatus getStatus() {
        return status;
    }

    public void setStatus(ShiftReservationStatus status) {
        this.status = status;
    }

    public LocalDateTime getCheckInReminderSentAt() {
        return checkInReminderSentAt;
    }

    public void setCheckInReminderSentAt(LocalDateTime checkInReminderSentAt) {
        this.checkInReminderSentAt = checkInReminderSentAt;
    }

    public LocalDateTime getCheckedOutAt() {
        return checkedOutAt;
    }

    public void setCheckedOutAt(LocalDateTime checkedOutAt) {
        this.checkedOutAt = checkedOutAt;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public Boolean getEndOverrunPenaltyApplied() {
        return endOverrunPenaltyApplied;
    }

    public void setEndOverrunPenaltyApplied(Boolean endOverrunPenaltyApplied) {
        this.endOverrunPenaltyApplied = endOverrunPenaltyApplied;
    }
}
