# A.13 API schemas

Referencia de esquemas JSON de la API. Todos los nombres de campo usan **snake_case**.

## A.13.1 Comercio

BusinessCreateDTO

name — string
address — string
email — string
phone — string
active — boolean
latitude — number (float64)
longitude — number (float64)
pool_id — integer (int64)
payout_cbu — string
payout_alias — string

BusinessDTO

id — integer (int64)
name — string
address — string
email — string
phone — string
active — boolean
pool_id — integer (int64)
latitude — number (float64)
longitude — number (float64)
pool_center_latitude — number (float64)
pool_center_longitude — number (float64)
pool_operation_radius_meters — integer (int32)
payout_cbu — string
payout_alias — string

BusinessCostsDTO

liquidation_id — integer (int64)
pool_id — integer (int64)
pool_total_cost — number (decimal)
equal_share_ratio — number (decimal)
reconciliation_ok — boolean
businesses — array of BusinessCostLine

BusinessServicePaymentDTO

id — integer (int64)
liquidation_id — integer (int64)
business_id — integer (int64)
business_name — string
amount — number (decimal)
status — string (enum)
has_proof — boolean
proof_uploaded_at — string (date-time)
reviewed_at — string (date-time)
rejection_reason — string

BusinessOperationalMetricsDTO

business_id — integer (int64)
delivered_count — integer (int64)
cancelled_count — integer (int64)
success_rate — number (float64)
assigned_within_threshold_pct — number (float64)
assignment_threshold_minutes — integer (int32)
avg_assignment_minutes — number (float64)
median_assignment_minutes — number (float64)
avg_pickup_minutes — number (float64)
median_pickup_minutes — number (float64)
avg_total_delivery_minutes — number (float64)
median_total_delivery_minutes — number (float64)
pool_delivered_count — integer (int64)
pool_share_pct — number (float64)
geocode_failed_count — integer (int64)
orders_by_day — array of DailyCountDTO
orders_by_hour — array of HourlyCountDTO
orders_by_weekday — array of WeekdayCountDTO
delivery_minutes_histogram — array of DurationBucketCountDTO
distance_buckets — array of DistanceBucketCountDTO
previous_delivered_count — integer (int64)
previous_success_rate — number (float64)
previous_avg_total_delivery_minutes — number (float64)

## A.13.2 Repartidor

RiderCreateDTO

first_name — string
surname — string
email — string
phone — string
identification — string
type — string (enum: BIKE | MOTORCYCLE | CAR)
license_plate — string
active — boolean
latitude — number (float64)
longitude — number (float64)
pool_id — integer (int64)
current_cash_amount — number (decimal)
cash_limit — number (decimal)
payout_cbu — string
payout_alias — string

RiderDTO

id — integer (int64)
first_name — string
surname — string
email — string
phone — string
identification — string
type — string (enum: BIKE | MOTORCYCLE | CAR)
license_plate — string
on_shift — boolean
active — boolean
latitude — number (float64)
longitude — number (float64)
location_updated_at — string (date-time)
pool_id — integer (int64)
current_cash_amount — number (decimal)
cash_limit — number (decimal)
cash_settlement_blocked — boolean
settlement_required — boolean
settlement_hint_message — string
settlement_hint_business_name — string
settlement_due_business_id — integer (int64)
settlement_due_business_name — string
settlement_due_deadline_at — string (date-time)
payout_cbu — string
payout_alias — string
pool_join_blocked — boolean
pool_join_blocked_reason — string

RiderLocationUpdateDTO

latitude — number (float64)
longitude — number (float64)

RiderCashBalanceDTO

current_cash_amount — number (decimal)
cash_limit — number (decimal)
cash_settlement_blocked — boolean
settlement_required — boolean

RiderPushTokenPatchDTO

expo_push_token — string

RiderJoinPoolDTO

invitation_token — string
reservation_requests — array of ShiftReservationRequestDTO
terms_version — string
terms_accepted — boolean

LeavePoolDTO

business_id — integer (int64)

PayoutDetailsPatchDTO

payout_cbu — string
payout_alias — string

## A.13.3 Pedido

OrderCreateDTO

description — string
destination_address — string
destination_latitude — number (float64)
destination_longitude — number (float64)
business_id — integer (int64)
amount — number (decimal)
notes — string
client_phone — string
estimated_ready_time — string (date-time, UTC)
payment_method — string

OrderDTO

id — integer (int64)
description — string
destination_address — string
destination_latitude — number (float64)
destination_longitude — number (float64)
status — string (enum: PENDING | READY | ASSIGNED | IN_TRAVEL | DELIVERED | CANCELLED)
business — object (BusinessDTO)
rider — object (RiderDTO)
amount — number (decimal)
creation_date — string (date-time)
notes — string
client_phone — string
estimated_ready_time — string (date-time, UTC)
payment_method — string
geocode_failed — boolean

OrderEmbeddedRiderDTO (`rider` en OrderDTO; solo id, name, phone)

id — integer (int64)
name — string
phone — string

OrderPageDTO

content — array of OrderDTO
total_elements — integer (int64)
page — integer (int32)
size — integer (int32)
total_pages — integer (int32)

OrderStatusPatchDTO

status — string (enum: PENDING | READY | ASSIGNED | IN_TRAVEL | DELIVERED | CANCELLED)

OrderIncidentCreateDTO

code — string (enum)
notes — string

OrderIncidentDTO

id — integer (int64)
order_id — integer (int64)
rider_id — integer (int64)
code — string (enum)
code_label — string
notes — string
created_at — string (date-time)
resolved_by — string

PersistGeocodedCoordsDTO

latitude — number (float64)
longitude — number (float64)

## A.13.4 Pool

PoolCreateDTO

name — string
center_latitude — number (float64)
center_longitude — number (float64)
cash_limit_default — number (decimal)
operation_radius_meters — integer (int32)
active — boolean
hourly_rate — number (decimal)
cost_equal_share_ratio — number (decimal)
settlement_grace_hours — integer (int32)
open_for_requests — boolean
max_riders — integer (int32)
max_businesses — integer (int32)

PoolDTO

id — integer (int64)
name — string
admin_auth_user_id — string
cash_limit_default — number (decimal)
operation_radius_meters — integer (int32)
center_latitude — number (float64)
center_longitude — number (float64)
active — boolean
hourly_rate — number (decimal)
cost_equal_share_ratio — number (decimal)
settlement_grace_hours — integer (int32)
open_for_requests — boolean
max_riders — integer (int32)
max_businesses — integer (int32)

PoolGeoDTO

center_latitude — number (float64)
center_longitude — number (float64)
operation_radius_meters — integer (int32)

PoolRiderPayPatchDTO

hourly_rate — number (decimal)
cost_equal_share_ratio — number (decimal)

PoolRemovalDTO

removal_reason — string

PoolTermsDTO

pool_id — integer (int64)
terms_version — string
terms_text — string

PoolRosterDTO

pool — object (PoolDTO)
businesses — array of PoolRosterBusinessDTO
riders — array of PoolRosterRiderDTO

PoolRosterBusinessDTO

id — integer (int64)
name — string
phone — string
is_admin — boolean

PoolRosterRiderDTO

id — integer (int64)
name — string
phone — string
current_cash_amount — number (decimal)
cash_limit — number (decimal)
cash_settlement_blocked — boolean
settlement_required — boolean
settlement_due_business_id — integer (int64)
settlement_due_business_name — string
settlement_due_deadline_at — string (date-time)

PoolPayoutInfoDTO

pool_id — integer (int64)
admin_payout_cbu — string
admin_payout_alias — string
my_payout_cbu — string
my_payout_alias — string
rider_payouts — array of PoolPayoutRiderLineDTO
business_payouts — array of PoolPayoutBusinessLineDTO

PoolPayoutBusinessLineDTO

business_id — integer (int64)
business_name — string
payout_cbu — string
payout_alias — string

PoolPayoutRiderLineDTO

rider_id — integer (int64)
rider_name — string
phone — string
payout_cbu — string
payout_alias — string

PoolPlanningDiagnosticsDTO

pool_id — integer (int64)
ready_orders — integer (int64)
riders_in_pool — integer (int32)
riders_on_shift — integer (int32)
riders_eligible — integer (int32)
riders_plannable — integer (int32)
can_assign — boolean
hints — array of string

PlanningRunReportDTO

pool_id — integer (int64)
completed_at — string (date-time)
optimizer_used — string
ready_total_in_pool — integer (int64)
prefetch_limit — integer (int32)
pending_fetched — integer (int32)
batch_size — integer (int32)
proposals_before_validation — integer (int32)
proposals_after_validation — integer (int32)
assign_persisted — integer (int32)
assign_failed — integer (int32)
external_planner_called — boolean
fell_back_to_local_greedy — boolean
routing_calls_used — integer (int32)
pending_wait_p50_minutes — number (float64)
pending_wait_p95_minutes — number (float64)
primary_cluster_cell — string
assign_failure_reasons — Integer>
matrix_infeasible_reasons — Integer>

## A.13.5 Turnos y reservas

PoolShiftSlotCreateDTO

day_of_week — string (enum: MONDAY…SUNDAY)
local_date — string (date)
start_time — string (time)
end_time — string (time)
label — string
max_motorcycles — integer (int32)
active — boolean

PoolShiftSlotDTO

id — integer (int64)
pool_id — integer (int64)
day_of_week — string (enum: MONDAY…SUNDAY)
local_date — string (date)
start_time — string (time)
end_time — string (time)
label — string
max_motorcycles — integer (int32)
active — boolean

PoolShiftSlotPatchDTO

day_of_week — string (enum: MONDAY…SUNDAY)
local_date — string (date)
start_time — string (time)
end_time — string (time)
label — string
max_motorcycles — integer (int32)
active — boolean

PoolShiftSlotExceptionCreateDTO

service_date — string (date)
cancelled — boolean
start_time — string (time)
end_time — string (time)
label — string
max_motorcycles — integer (int32)

PoolShiftSlotExceptionDTO

id — integer (int64)
slot_id — integer (int64)
service_date — string (date)
cancelled — boolean
start_time — string (time)
end_time — string (time)
label — string
max_motorcycles — integer (int32)

ShiftReservationCreateDTO

rider_id — integer (int64)
slot_id — integer (int64)

ShiftReservationDTO

id — integer (int64)
rider_id — integer (int64)
rider_name — string
pool_id — integer (int64)
slot_id — integer (int64)
service_date — string (date)
day_of_week — string (enum: MONDAY…SUNDAY)
start_time — string (time)
end_time — string (time)
slot_label — string
checked_in — boolean
checked_in_at — string (date-time)
checked_out_at — string (date-time)

ShiftReservationRequestDTO

slot_id — integer (int64)

ShiftReservationEventDTO

id — integer (int64)
reservation_id — integer (int64)
rider_id — integer (int64)
rider_name — string
pool_id — integer (int64)
slot_id — integer (int64)
service_date — string (date)
start_time — string (time)
end_time — string (time)
slot_label — string
event_type — ShiftReservationEventType
occurred_at — string (date-time, UTC)
metadata_json — string

ShiftCheckInDTO

latitude — number (float64)
longitude — number (float64)

ShiftSlotAvailabilityDTO

slot_id — integer (int64)
pool_id — integer (int64)
service_date — string (date)
day_of_week — string (enum: MONDAY…SUNDAY)
start_time — string (time)
end_time — string (time)
label — string
max_motorcycles — integer (int32)
booked_count — integer (int32)
spots_remaining — integer (int32)

## A.13.6 Liquidación y pago a repartidores

LiquidationCreateDTO

pool_id — integer (int64)
period_start — string (date-time)
period_end — string (date-time)

LiquidationDTO

id — integer (int64)
pool_id — integer (int64)
period_start — string (date-time)
period_end — string (date-time)
status — string (enum: OPEN | CLOSED)
created_at — string (date-time)
closed_at — string (date-time)

LiquidationSummaryDTO

liquidation_id — integer (int64)
pool_id — integer (int64)
orders_delivered_count — integer (int64)
cash_collected_total — number (decimal)
cash_settled_total — number (decimal)

RiderPayPreviewDTO

pool_id — integer (int64)
liquidation_id — integer (int64)
period_start — string (date-time)
period_end — string (date-time)
pool_total_cost — number (decimal)
equal_share_ratio — number (decimal)
reconciliation_ok — boolean
hour_policy — string
dynamic_fallback — string
preview — boolean
riders — array of RiderPayLine
businesses — array of BusinessCostLine
adjustments — array of AdjustmentLine

RiderPaySnapshot

pool_id — integer (int64)
liquidation_id — integer (int64)
period_start — string (date-time)
period_end — string (date-time)
pool_total_cost — number (decimal)
equal_share_ratio — number (decimal)
reconciliation_ok — boolean
hour_policy — string
dynamic_fallback — string
riders — array of RiderPayLine
businesses — array of BusinessCostLine
adjustments — array of AdjustmentLine

RiderPayLine

rider_id — integer (int64)
rider_name — string
vehicle_type — string
hours_billed — number (decimal)
hourly_rate — number (decimal)
gross_honorarium — number (decimal)
penalties_total — number (decimal)
bonuses_total — number (decimal)
cash_compensation — number (decimal)
net_honorarium — number (decimal)
cash_settlement_blocked — boolean
hours_payment_blocked — boolean
slots_completed — integer (int32)

BusinessCostLine

business_id — integer (int64)
business_name — string
deliveries_count — integer (int64)
equal_share — number (decimal)
dynamic_share — number (decimal)
total_cost — number (decimal)

AdjustmentLine

id — integer (int64)
rider_id — integer (int64)
type — string
code — string
amount — number (decimal)
order_id — integer (int64)
notes — string

RiderPayAdjustmentCreateDTO

rider_id — integer (int64)
type — string (enum: PENALTY | BONUS)
code — string (enum)
amount — number (decimal)
order_id — integer (int64)
notes — string

RiderPayAdjustmentDTO

id — integer (int64)
rider_id — integer (int64)
rider_name — string
liquidation_id — integer (int64)
order_id — integer (int64)
type — string (enum: PENALTY | BONUS)
code — string (enum)
amount — number (decimal)
notes — string
created_at — string (date-time)

RiderPayoutDTO

id — integer (int64)
liquidation_id — integer (int64)
rider_id — integer (int64)
rider_name — string
amount — number (decimal)
status — RiderPayoutStatus
paid_at — string (date-time)
paid_by_auth_user_id — string
has_proof — boolean
proof_uploaded_at — string (date-time)

## A.13.7 Compensación diaria y rendición de efectivo

CashBalancePreviewDTO

pool_id — integer (int64)
liquidation_id — integer (int64)
period_start — string (date-time)
period_end — string (date-time)
preview — boolean
lines — array of CashBalanceLine
pool_cash_collected_total — number (decimal)
pool_cash_settled_confirmed_total — number (decimal)
reconciliation_ok — boolean

CashBalanceSnapshot

pool_id — integer (int64)
liquidation_id — integer (int64)
period_start — string (date-time)
period_end — string (date-time)
lines — array of CashBalanceLine
pool_cash_collected_total — number (decimal)
pool_cash_settled_confirmed_total — number (decimal)
reconciliation_ok — boolean

CashBalanceLine

business_id — integer (int64)
business_name — string
cash_origin_total — number (decimal)
cash_destination_total — number (decimal)
service_cost — number (decimal)
net_balance — number (decimal)
action — string (enum: PAY_TO_ADMIN | RECEIVE_FROM_ADMIN | BALANCED)

CashCompensationConfigDTO

pool_id — integer (int64)
daily_cash_compensation_enabled — boolean
daily_cash_compensation_time — string (time)
daily_cash_compensation_timezone — string
daily_compensation_grace_hours — integer (int32)
require_all_inbound_before_payout — boolean
next_cut_at — string (date-time)
admin_payout_configured — boolean

CashCompensationConfigPatchDTO

daily_cash_compensation_enabled — boolean
daily_cash_compensation_time — string (time)
daily_cash_compensation_timezone — string
daily_compensation_grace_hours — integer (int32)
require_all_inbound_before_payout — boolean

CashCompensationCycleDTO

id — integer (int64)
pool_id — integer (int64)
period_start — string (date-time)
period_end — string (date-time)
status — CashCompensationCycleStatus
reconciliation_ok — boolean
created_at — string (date-time)
closed_at — string (date-time)
transfers — array of CashCompensationTransferDTO
inbound_total — number (decimal)
outbound_total — number (decimal)
inbound_approved_count — integer (int64)
inbound_total_count — integer (int64)
outbound_paid_count — integer (int64)
outbound_total_count — integer (int64)

CashCompensationTransferDTO

id — integer (int64)
cycle_id — integer (int64)
business_id — integer (int64)
business_name — string
direction — CashCompensationTransferDirection
amount — number (decimal)
status — string (enum)
cash_origin_total — number (decimal)
cash_destination_total — number (decimal)
net_balance — number (decimal)
has_proof — boolean
proof_uploaded_at — string (date-time)
reviewed_at — string (date-time)
rejection_reason — string
admin_notes — string
proof_deadline_at — string (date-time)

CashCompensationReviewDTO

approved — boolean
reason — string

CashCompensationCatchUpDTO

created_count — integer (int32)

CashCollectedDTO

order_id — integer (int64)

CashSettlementDTO

rider_id — integer (int64)
business_id — integer (int64)
amount — number (decimal)
suggested_business_id — integer (int64)

CashSettlementResponse

id — integer (int64)
rider_id — integer (int64)
rider_name — string
rider_phone — string
business_id — integer (int64)
business_name — string
business_phone — string
amount — number (decimal)
status — string (enum)
created_at — string (date-time)
confirmed_at — string (date-time)
rejected_at — string (date-time)
rejection_reason — string
suggested_business_id — integer (int64)

CashSettlementRejectDTO

reason — string

CashSettlementBlockedPatchDTO

blocked — boolean
reason — string

SettlementSuggestionDTO

suggested_business_id — integer (int64)
suggested_business_name — string
reason — SettlementSuggestionReason
message — string
active_order_id — integer (int64)
amount_suggested — number (decimal)

## A.13.8 Pagos

PaymentDTO

id — integer (int64)
rider_id — integer (int64)
business_id — integer (int64)
order_id — integer (int64)
type — PaymentType
amount — number (decimal)
status — string (enum)
created_at — string (date-time)

## A.13.9 Ingreso al pool, discovery e invitaciones

PoolJoinDTO

business_id — integer (int64)
terms_version — string
terms_accepted — boolean

PoolJoinPreviewDTO

pool_id — integer (int64)
pool_name — string
invitee_type — string
terms_version — string
terms_text — string

PoolJoinRequestCreateDTO

business_id — integer (int64)
message — string
terms_version — string
terms_accepted — boolean

PoolJoinRequestDTO

id — integer (int64)
pool_id — integer (int64)
pool_name — string
requester_type — string
requester_id — integer (int64)
requester_name — string
status — string
message — string
rejection_reason — string
distance_meters — number (float64)
created_at — string (date-time)
resolved_at — string (date-time)
expires_at — string (date-time)

PoolJoinRequestResolveDTO

status — string
rejection_reason — string

PoolJoinRequestCompleteDTO

reservation_requests — array of ShiftReservationRequestDTO

PoolDiscoveryCardDTO

pool_id — integer (int64)
name — string
distance_meters — number (float64)
operation_radius_meters — integer (int32)
hourly_rate — number (decimal)
member_counts — object (MemberCounts)
capacity — object (Capacity)
open_for_requests — boolean
has_capacity — boolean
my_request — object (MyRequestSummary)

MemberCounts

riders — integer (int64)
businesses — integer (int64)

Capacity

max_riders — integer (int32)
max_businesses — integer (int32)
riders_open — integer (int32)
businesses_open — integer (int32)

MyRequestSummary

id — integer (int64)
status — string
created_at — string (date-time)

PoolInvitationDTO

token — string
pool_id — integer (int64)
expires_at — string (date-time)
invitee_type — string

## A.13.10 Métricas

PoolMetricsDTO

period — object (PoolMetricsPeriodDTO)
business — object (BusinessOperationalMetricsDTO)
pool — object (PoolHealthMetricsDTO)

PoolMetricsPeriodDTO

type — string
start — string (date-time)
end — string (date-time)
liquidation_id — integer (int64)

PoolHealthMetricsDTO

delivered_count — integer (int64)
cancelled_count — integer (int64)
shift_reserved_count — integer (int64)
shift_completed_count — integer (int64)
shift_completion_rate — number (float64)
riders_cash_blocked_count — integer (int64)
orders_abandoned_count — integer (int64)
orders_reassigned_count — integer (int64)
penalties_total — number (decimal)
planning_wait_p50_minutes — number (float64)
planning_wait_p95_minutes — number (float64)
planning_snapshot_at — string (date-time)
planning_runs_in_period — integer (int64)

DailyCountDTO

date — string (date)
count — integer (int64)

HourlyCountDTO

hour — integer (int32)
count — integer (int64)

WeekdayCountDTO

weekday — integer (int32)
count — integer (int64)

DurationBucketCountDTO

label — string
count — integer (int64)

DistanceBucketCountDTO

label — string
count — integer (int64)

## A.13.11 Administrador y registro

AdminProfileDTO

auth_user_id — string
email — string
name — string
payout_cbu — string
payout_alias — string

AdminProfilePatchDTO

name — string
payout_cbu — string
payout_alias — string

InternalAdminRegistrationDTO

supabase_user_id — string
email — string
name — string
payout_cbu — string
payout_alias — string

InternalCommerceRegistrationDTO

supabase_user_id — string
name — string
address — string
email — string
phone — string
pool_id — integer (int64)
latitude — number (float64)
longitude — number (float64)
payout_cbu — string
payout_alias — string

## A.13.12 Contexto de mapa

PoolMapContextDTO

pool_id — integer (int64)
locale_pins — array of PoolMapLocalePinDTO
stop_pins — array of PoolMapStopPinDTO

PoolMapLocalePinDTO

label — string
latitude — number (float64)
longitude — number (float64)
is_own — boolean

PoolMapStopPinDTO

label — string
latitude — number (float64)
longitude — number (float64)
kind — string
is_own — boolean
status — string

## A.13.13 Cumplimiento

RiderComplianceEventDTO

id — integer (int64)
rider_id — integer (int64)
rider_name — string
pool_id — integer (int64)
code — string (enum)
occurred_at — string (date-time)
metadata_json — string

## A.13.14 Paginación

CursorPageDTO

items — array of T (según endpoint)
has_more — boolean
next_cursor — integer (int64) | null
