"""Motor de simulación: tiempo comprimido, movimiento en ruta y estados de pedido."""

from __future__ import annotations

import enum
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

from baselines.eligibility import OrderState, PoolContext, RiderState
from baselines.random_assigner import Assignment
from delivery_timeline import LatLon, position_on_path
from geo_utils import distance_meters
from geoapify_routing import RouteProvider
from scenario_builder import ScenarioDef
from snapshot import ScenarioSnapshot

DEFAULT_RIDER_SPEED_KMH = 28.0
DEFAULT_PICKUP_STOP_SEC = 40.0
DEFAULT_DELIVERY_STOP_SEC = 20.0


@dataclass
class MotionParams:
    rider_speed_kmh: float = DEFAULT_RIDER_SPEED_KMH
    pickup_stop_min: float = DEFAULT_PICKUP_STOP_SEC / 60.0
    delivery_stop_min: float = DEFAULT_DELIVERY_STOP_SEC / 60.0

    @classmethod
    def from_scenario(cls, scenario: ScenarioDef) -> MotionParams:
        return cls(
            rider_speed_kmh=float(scenario.rider_speed_kmh),
            pickup_stop_min=float(scenario.pickup_stop_seconds) / 60.0,
            delivery_stop_min=float(scenario.delivery_stop_seconds) / 60.0,
        )


def _path_from(start: LatLon, end: LatLon, routed: List[LatLon]) -> List[LatLon]:
    """Asegura que la polilínea arranque en `start` (evita saltos al interpolar p=0)."""
    if not routed:
        return [start, end]
    if distance_meters(start[0], start[1], routed[0][0], routed[0][1]) > 80.0:
        return [start] + routed
    return routed


def _travel_minutes(distance_m: float, speed_kmh: float) -> float:
    if distance_m <= 0:
        return 0.0
    speed_mpm = speed_kmh * 1000.0 / 60.0
    if speed_mpm <= 0:
        return 0.0
    return distance_m / speed_mpm


class TripPhase(enum.Enum):
    TO_PICKUP = "to_pickup"
    PICKUP_STOP = "pickup_stop"
    TO_DEST = "to_dest"
    DELIVERY_STOP = "delivery_stop"
    DONE = "done"


@dataclass
class SimTrip:
    spec_key: str
    order_id: Optional[int]
    rider_id: int
    pickup: LatLon
    dest: LatLon
    pickup_path: List[LatLon]
    delivery_path: List[LatLon]
    phase: TripPhase = TripPhase.TO_PICKUP
    phase_elapsed_min: float = 0.0
    phase_duration_min: float = 0.0
    pickup_travel_min: float = 0.0
    delivery_travel_min: float = 0.0

    def refresh_paths_from(self, start: LatLon, router: RouteProvider) -> None:
        """Recalcula rutas desde la posición actual (p. ej. al sacar un viaje de la cola)."""
        self.pickup_path = _path_from(start, self.pickup, router.route(start, self.pickup))
        self.delivery_path = _path_from(
            self.pickup, self.dest, router.route(self.pickup, self.dest)
        )
        self.phase = TripPhase.TO_PICKUP
        self.phase_elapsed_min = 0.0

    def activate_from(
        self, start: LatLon, router: RouteProvider, motion: MotionParams
    ) -> None:
        """Calcula rutas y tiempos al volver activo un viaje (nunca usar rutas de la cola tal cual)."""
        self.refresh_paths_from(start, router)
        self.recompute_durations(motion, router)

    def recompute_durations(self, motion: MotionParams, router: RouteProvider) -> None:
        pickup_m = router.path_length_m(self.pickup_path)
        delivery_m = router.path_length_m(self.delivery_path)
        self.pickup_travel_min = _travel_minutes(pickup_m, motion.rider_speed_kmh)
        self.delivery_travel_min = _travel_minutes(delivery_m, motion.rider_speed_kmh)
        self._set_phase_duration(motion)

    def _set_phase_duration(self, motion: MotionParams) -> None:
        if self.phase == TripPhase.TO_PICKUP:
            self.phase_duration_min = self.pickup_travel_min
        elif self.phase == TripPhase.PICKUP_STOP:
            self.phase_duration_min = motion.pickup_stop_min
        elif self.phase == TripPhase.TO_DEST:
            self.phase_duration_min = self.delivery_travel_min
        elif self.phase == TripPhase.DELIVERY_STOP:
            self.phase_duration_min = motion.delivery_stop_min
        else:
            self.phase_duration_min = 0.0

    def position(self) -> LatLon:
        if self.phase == TripPhase.TO_PICKUP:
            p = (
                self.phase_elapsed_min / self.phase_duration_min
                if self.phase_duration_min > 0
                else 0.0
            )
            return position_on_path(self.pickup_path, min(1.0, max(0.0, p)))
        if self.phase == TripPhase.PICKUP_STOP:
            return self.pickup
        if self.phase == TripPhase.TO_DEST:
            p = (
                self.phase_elapsed_min / self.phase_duration_min
                if self.phase_duration_min > 0
                else 0.0
            )
            return position_on_path(self.delivery_path, min(1.0, max(0.0, p)))
        if self.phase in (TripPhase.DELIVERY_STOP, TripPhase.DONE):
            return self.dest
        return self.pickup


@dataclass
class SimOrder:
    spec_key: str
    order_id: Optional[int]
    business_id: int
    pickup_lat: float
    pickup_lon: float
    dest_lat: float
    dest_lon: float
    amount: float
    payment_method: str
    wait_minutes: int
    status: str = "PENDING"
    assigned_rider_id: Optional[int] = None
    ready_at_sim_min: Optional[float] = None
    assigned_at_sim_min: Optional[float] = None
    delivered_at_sim_min: Optional[float] = None


@dataclass
class SimRider:
    rider_id: int
    spec_key: str
    lat: float
    lon: float
    current_cash: Decimal
    cash_limit: Decimal
    current_trip: Optional[SimTrip] = None
    trip_queue: List[SimTrip] = field(default_factory=list)

    def active_load(self) -> int:
        n = len(self.trip_queue)
        if self.current_trip is not None and self.current_trip.phase != TripPhase.DONE:
            n += 1
        return n

    def position(self) -> LatLon:
        if self.current_trip and self.current_trip.phase != TripPhase.DONE:
            return self.current_trip.position()
        return (self.lat, self.lon)


@dataclass
class SimEvent:
    kind: str
    sim_min: float
    rider_id: Optional[int] = None
    order_id: Optional[int] = None
    spec_key: Optional[str] = None
    lat: Optional[float] = None
    lon: Optional[float] = None
    status: Optional[str] = None


@dataclass
class SimWorld:
    snapshot: ScenarioSnapshot
    scenario: ScenarioDef
    motion: MotionParams
    router: RouteProvider
    sim_min: float = 0.0
    orders: Dict[str, SimOrder] = field(default_factory=dict)
    riders: Dict[int, SimRider] = field(default_factory=dict)
    assignments: List[Assignment] = field(default_factory=list)
    assigned_keys: Set[str] = field(default_factory=set)
    routed_km_by_spec: Dict[str, float] = field(default_factory=dict)
    events: List[SimEvent] = field(default_factory=list)
    _pending_events: List[SimEvent] = field(default_factory=list)

    def pool_context(self) -> PoolContext:
        return PoolContext(
            center_latitude=self.snapshot.pool_center_lat,
            center_longitude=self.snapshot.pool_center_lon,
            operation_radius_meters=self.snapshot.operation_radius_meters,
        )

    def advance_to(self, target_sim_min: float) -> None:
        if target_sim_min < self.sim_min:
            return
        delta = target_sim_min - self.sim_min
        remaining = delta
        while remaining > 1e-9:
            step = min(remaining, 0.25)
            self._tick(step)
            remaining -= step
        self.sim_min = target_sim_min

    def has_active_deliveries(self) -> bool:
        for rider in self.riders.values():
            if rider.active_load() > 0:
                return True
        for order in self.orders.values():
            if order.status in ("ASSIGNED", "IN_TRAVEL"):
                return True
        return False

    def has_ready_unassigned(self) -> bool:
        return any(
            o.status == "READY" and o.spec_key not in self.assigned_keys
            for o in self.orders.values()
        )

    def all_orders_delivered(self) -> bool:
        return bool(self.orders) and all(o.status == "DELIVERED" for o in self.orders.values())

    def advance_until_scenario_complete(
        self,
        *,
        step_min: float = 0.5,
        max_extra_min: float = 240.0,
        on_step: Optional[Callable[[SimWorld], None]] = None,
        max_assign_only_ticks: int = 12,
    ) -> float:
        """
        Avanza hasta que todos los pedidos estén DELIVERED.
        on_step: reasignar / planning cuando hay cupo (p. ej. tras liberar carga).
        """
        deadline = self.sim_min + max(0.0, max_extra_min)
        assign_only_ticks = 0
        while self.sim_min < deadline:
            if on_step is not None:
                on_step(self)
            if self.all_orders_delivered():
                last = self.last_delivered_at_sim_min()
                if last is not None:
                    self.sim_min = last
                return self.sim_min

            if self.has_active_deliveries():
                assign_only_ticks = 0
                self.advance_to(min(self.sim_min + step_min, deadline))
            elif self.has_ready_unassigned():
                assign_only_ticks += 1
                if assign_only_ticks >= max_assign_only_ticks:
                    break
            else:
                break

        last = self.last_delivered_at_sim_min()
        if last is not None and self.all_orders_delivered():
            self.sim_min = last
        return self.sim_min

    def advance_until_deliveries_complete(
        self,
        *,
        step_min: float = 0.5,
        max_extra_min: float = 240.0,
    ) -> float:
        """
        Avanza el reloj hasta que no queden viajes activos ni pedidos en reparto.
        Devuelve sim_min final (≈ instante de la última entrega).
        """
        deadline = self.sim_min + max(0.0, max_extra_min)
        while self.sim_min < deadline and self.has_active_deliveries():
            self.advance_to(min(self.sim_min + step_min, deadline))
        last = self.last_delivered_at_sim_min()
        if last is not None:
            self.sim_min = last
        return self.sim_min

    def last_delivered_at_sim_min(self) -> Optional[float]:
        times = [
            o.delivered_at_sim_min
            for o in self.orders.values()
            if o.delivered_at_sim_min is not None
        ]
        return max(times) if times else None

    def _tick(self, delta_min: float) -> None:
        for rider in self.riders.values():
            self._advance_rider(rider, delta_min)
        self.sim_min += delta_min
        rec = getattr(self, "_position_recorder", None)
        if rec is not None:
            rec.on_tick(self)

    def _advance_rider(self, rider: SimRider, delta_min: float) -> None:
        while delta_min > 1e-9:
            if rider.current_trip is None:
                if rider.trip_queue:
                    next_trip = rider.trip_queue.pop(0)
                    next_trip.activate_from(rider.position(), self.router, self.motion)
                    rider.current_trip = next_trip
                    pos = next_trip.position()
                    rider.lat, rider.lon = pos
                else:
                    return
            trip = rider.current_trip
            need = trip.phase_duration_min - trip.phase_elapsed_min
            use = min(delta_min, need) if need > 0 else delta_min
            trip.phase_elapsed_min += use
            delta_min -= use
            lat, lon = trip.position()
            rider.lat, rider.lon = lat, lon
            self._emit_location(rider.rider_id, lat, lon)

            if trip.phase_duration_min > 0 and trip.phase_elapsed_min + 1e-9 < trip.phase_duration_min:
                return

            self._complete_phase(rider, trip)
            if trip.phase == TripPhase.DONE:
                rider.current_trip = None
                rider.lat, rider.lon = trip.dest

    def _complete_phase(self, rider: SimRider, trip: SimTrip) -> None:
        order = self.orders[trip.spec_key]
        if trip.phase == TripPhase.TO_PICKUP:
            trip.phase = TripPhase.PICKUP_STOP
            trip.phase_elapsed_min = 0.0
            trip._set_phase_duration(self.motion)
        elif trip.phase == TripPhase.PICKUP_STOP:
            order.status = "IN_TRAVEL"
            self._emit_status(trip, "IN_TRAVEL")
            trip.phase = TripPhase.TO_DEST
            trip.phase_elapsed_min = 0.0
            trip.delivery_path = _path_from(
                trip.pickup, trip.dest, trip.delivery_path
            )
            trip._set_phase_duration(self.motion)
        elif trip.phase == TripPhase.TO_DEST:
            trip.phase = TripPhase.DELIVERY_STOP
            trip.phase_elapsed_min = 0.0
            trip._set_phase_duration(self.motion)
        elif trip.phase == TripPhase.DELIVERY_STOP:
            order.status = "DELIVERED"
            order.delivered_at_sim_min = self.sim_min
            pickup_m = self.router.path_length_m(trip.pickup_path)
            delivery_m = self.router.path_length_m(trip.delivery_path)
            self.routed_km_by_spec[trip.spec_key] = round((pickup_m + delivery_m) / 1000.0, 2)
            self._emit_status(trip, "DELIVERED")
            trip.phase = TripPhase.DONE
            trip.phase_elapsed_min = 0.0

    def mark_ready(self, spec_key: str) -> None:
        order = self.orders[spec_key]
        if order.status == "PENDING":
            order.status = "READY"
            order.ready_at_sim_min = self.sim_min

    def register_assignment(
        self,
        spec_key: str,
        rider_id: int,
        *,
        order_id: Optional[int] = None,
    ) -> bool:
        if spec_key in self.assigned_keys:
            return False
        order = self.orders[spec_key]
        if order.status not in ("READY", "ASSIGNED"):
            return False
        if order.status == "ASSIGNED" and order.assigned_rider_id == rider_id:
            self._start_trip(spec_key, rider_id)
            return False
        order.status = "ASSIGNED"
        order.assigned_rider_id = rider_id
        if order.assigned_at_sim_min is None:
            order.assigned_at_sim_min = self.sim_min
        if order_id is not None:
            order.order_id = order_id
        self.assigned_keys.add(spec_key)
        self.assignments.append(Assignment(spec_key, rider_id))
        # ASSIGNED en API solo vía planning/assign; el bench Python es in-memory.
        self._start_trip(spec_key, rider_id)
        return True

    def _start_trip(self, spec_key: str, rider_id: int) -> None:
        order = self.orders[spec_key]
        rider = self.riders[rider_id]
        pickup = (order.pickup_lat, order.pickup_lon)
        dest = (order.dest_lat, order.dest_lon)
        trip = SimTrip(
            spec_key=spec_key,
            order_id=order.order_id,
            rider_id=rider_id,
            pickup=pickup,
            dest=dest,
            pickup_path=[],
            delivery_path=[],
        )
        if rider.current_trip is None:
            trip.activate_from(rider.position(), self.router, self.motion)
            rider.current_trip = trip
            pos = trip.position()
            rider.lat, rider.lon = pos
        else:
            rider.trip_queue.append(trip)

    def ready_unassigned_order_states(self) -> List[OrderState]:
        out: List[OrderState] = []
        for o in self.orders.values():
            if o.status == "READY" and o.spec_key not in self.assigned_keys:
                out.append(
                    OrderState(
                        order_key=o.spec_key,
                        business_id=o.business_id,
                        pickup_latitude=o.pickup_lat,
                        pickup_longitude=o.pickup_lon,
                        destination_latitude=o.dest_lat,
                        destination_longitude=o.dest_lon,
                        amount=Decimal(str(o.amount)),
                        payment_method=o.payment_method,
                    )
                )
        return out

    def rider_states(self) -> List[RiderState]:
        return [
            RiderState(
                rider_id=r.rider_id,
                latitude=r.position()[0],
                longitude=r.position()[1],
                current_cash=r.current_cash,
                cash_limit=r.cash_limit,
                active_load=r.active_load(),
            )
            for r in self.riders.values()
        ]

    def drain_events(self) -> List[SimEvent]:
        out = list(self._pending_events)
        self._pending_events.clear()
        return out

    def _emit_location(self, rider_id: int, lat: float, lon: float) -> None:
        self._pending_events.append(
            SimEvent(
                kind="rider_location",
                sim_min=self.sim_min,
                rider_id=rider_id,
                lat=lat,
                lon=lon,
            )
        )

    def _emit_status(self, trip: SimTrip, status: str) -> None:
        self._pending_events.append(
            SimEvent(
                kind="order_status",
                sim_min=self.sim_min,
                rider_id=trip.rider_id,
                order_id=trip.order_id,
                spec_key=trip.spec_key,
                status=status,
            )
        )

    def _emit_status_for_order(self, order: SimOrder, status: str) -> None:
        self._pending_events.append(
            SimEvent(
                kind="order_status",
                sim_min=self.sim_min,
                order_id=order.order_id,
                spec_key=order.spec_key,
                status=status,
            )
        )


def build_sim_world(
    snapshot: ScenarioSnapshot,
    scenario: ScenarioDef,
    router: RouteProvider,
) -> SimWorld:
    motion = MotionParams.from_scenario(scenario)
    world = SimWorld(
        snapshot=snapshot,
        scenario=scenario,
        motion=motion,
        router=router,
    )
    for o in snapshot.orders:
        world.orders[o.spec_key] = SimOrder(
            spec_key=o.spec_key,
            order_id=o.order_id,
            business_id=o.business_id,
            pickup_lat=o.pickup_lat,
            pickup_lon=o.pickup_lon,
            dest_lat=o.dest_lat,
            dest_lon=o.dest_lon,
            amount=o.amount,
            payment_method=o.payment_method,
            wait_minutes=o.wait_minutes,
            status="PENDING",
        )
    for r in snapshot.riders:
        world.riders[r.rider_id] = SimRider(
            rider_id=r.rider_id,
            spec_key=r.spec_key,
            lat=r.lat,
            lon=r.lon,
            current_cash=Decimal(str(r.current_cash)),
            cash_limit=Decimal(str(r.cash_limit)),
        )
    return world


def run_incremental_assign(
    world: SimWorld,
    strategy: str,
    *,
    seed: int,
) -> None:
    from baselines.fifo_assigner import assign_fifo
    from baselines.nearest_assigner import assign_nearest
    from baselines.random_assigner import assign_random
    from baselines.round_robin_assigner import assign_round_robin
    from baselines.stalest_assigner import assign_stalest

    orders = world.ready_unassigned_order_states()
    if not orders:
        return
    riders = world.rider_states()
    pool = world.pool_context()
    max_active = world.snapshot.max_active_orders_per_rider
    wait_by_key = {o.spec_key: o.wait_minutes for o in world.orders.values()}
    age_by_key = {
        o.spec_key: float(o.ready_at_sim_min if o.ready_at_sim_min is not None else o.wait_minutes)
        for o in world.orders.values()
    }

    if strategy == "random":
        result = assign_random(orders, riders, pool, max_active, seed)
    elif strategy == "stalest":
        result = assign_stalest(orders, riders, pool, max_active, wait_by_key)
    elif strategy == "round_robin":
        result = assign_round_robin(orders, riders, pool, max_active)
    elif strategy == "nearest":
        result = assign_nearest(orders, riders, pool, max_active)
    elif strategy in ("fifo", "fifo_py"):
        result = assign_fifo(orders, riders, pool, max_active, age_by_key)
    else:
        raise ValueError(f"baseline desconocido: {strategy}")

    for a in result.assignments:
        world.register_assignment(a.order_key, a.rider_id)
