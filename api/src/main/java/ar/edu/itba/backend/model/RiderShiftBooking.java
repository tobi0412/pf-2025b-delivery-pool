package ar.edu.itba.backend.model;

import jakarta.persistence.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "rider_shift_bookings",
    uniqueConstraints = @UniqueConstraint(
        name = "uk_rider_shift_booking",
        columnNames = { "rider_id", "slot_id", "service_date" }
    )
)
public class RiderShiftBooking {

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

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ShiftBookingStatus status;

    @Column(name = "checked_in_at")
    private LocalDateTime checkedInAt;

    /** Recordatorio push ~15 min antes del slot (spec 016). */
    @Column(name = "check_in_reminder_sent_at")
    private LocalDateTime checkInReminderSentAt;

    @Column(name = "checked_out_at")
    private LocalDateTime checkedOutAt;

    /** Cancelación dentro de ventana de antelación (spec 012). */
    @Column(name = "late_cancel")
    private Boolean lateCancel;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = now;
        updatedAt = now;
        if (status == null) {
            status = ShiftBookingStatus.BOOKED;
        }
        if (lateCancel == null) {
            lateCancel = false;
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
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

    public ShiftBookingStatus getStatus() {
        return status;
    }

    public void setStatus(ShiftBookingStatus status) {
        this.status = status;
    }

    public LocalDateTime getCheckedInAt() {
        return checkedInAt;
    }

    public void setCheckedInAt(LocalDateTime checkedInAt) {
        this.checkedInAt = checkedInAt;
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

    public Boolean getLateCancel() {
        return lateCancel;
    }

    public void setLateCancel(Boolean lateCancel) {
        this.lateCancel = lateCancel;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}
