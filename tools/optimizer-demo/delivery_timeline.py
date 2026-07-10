"""Timeline de replay visual: arribo de pedidos + legs por rider."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Set, Tuple

from geo_utils import distance_meters, path_from
from metrics import StrategyResult
from geoapify_routing import RouteProvider
from snapshot import ScenarioSnapshot

LatLon = Tuple[float, float]

DEFAULT_GIF_DURATION_SEC = 60.0  # mínimo si el cálculo da menos
DEFAULT_MAX_ORDER_INTERVAL_SEC = 2.5
DEFAULT_FPS = 10
RIDER_SPEED_KMH = 28.0
PICKUP_STOP_SEC = 40.0
DELIVERY_STOP_SEC = 20.0
TRAILING_BUFFER_SEC = 4.0
MIN_GIF_DURATION_SEC = 25.0
MAX_GIF_DURATION_SEC = 300.0


@dataclass
class OrderAppearance:
    spec_key: str
    appear_at_sec: float
    assigned: bool
    pickup: LatLon
    dest: LatLon
    business_key: str


@dataclass
class TimelineLeg:
    spec_key: str
    rider_id: int
    rider_label: str
    pickup: LatLon
    dest: LatLon
    pickup_path: List[LatLon]
    delivery_path: List[LatLon]
    start_sec: float
    end_sec: float
    path_length_m: float
    pickup_travel_sec: float
    delivery_travel_sec: float
    pickup_stop_sec: float = PICKUP_STOP_SEC
    delivery_stop_sec: float = DELIVERY_STOP_SEC


@dataclass
class DeliveryTimeline:
    duration_sec: float
    fps: int
    order_interval_sec: float
    arrival_phase_end_sec: float
    orders: List[OrderAppearance]
    legs: List[TimelineLeg]
    assigned_spec_keys: Set[str]
    rider_starts: Dict[int, LatLon]
    bounds: Dict[str, float]
    routing_warnings: List[str] = field(default_factory=list)

    @property
    def frame_count(self) -> int:
        return max(1, int(self.duration_sec * self.fps))


def resolve_order(snapshot: ScenarioSnapshot, order_ref: Any) -> Optional[Any]:
    ref = str(order_ref)
    for o in snapshot.orders:
        if o.spec_key == ref:
            return o
        if o.order_id is not None and str(o.order_id) == ref:
            return o
    return None


def _spec_for_assignment(snapshot: ScenarioSnapshot, order_ref: Any) -> Optional[str]:
    o = resolve_order(snapshot, order_ref)
    return o.spec_key if o else None


def _travel_sec(distance_m: float) -> float:
    speed_mps = RIDER_SPEED_KMH * 1000.0 / 3600.0
    return distance_m / speed_mps if speed_mps > 0 else 0.0


def build_delivery_timeline(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
    router: RouteProvider,
    *,
    duration_sec: Optional[float] = None,
    fps: int = DEFAULT_FPS,
) -> DeliveryTimeline:
    """
    Timeline hasta que cada pedido asignado complete retiro + entrega.
    La duración del GIF se calcula automáticamente (no se corta a 60 s).
    """
    sorted_orders = sorted(snapshot.orders, key=lambda o: o.spec_key)
    n = len(sorted_orders)
    if n == 0:
        raise ValueError("El escenario no tiene pedidos")

    order_interval = DEFAULT_MAX_ORDER_INTERVAL_SEC
    arrival_phase_end = max(0.0, (n - 1) * order_interval)

    assigned_keys: Set[str] = set()
    for a in result.assignments:
        spec = _spec_for_assignment(snapshot, a.get("order_id"))
        if spec:
            assigned_keys.add(spec)

    appearances: List[OrderAppearance] = []
    for i, o in enumerate(sorted_orders):
        assigned = o.spec_key in assigned_keys
        appearances.append(
            OrderAppearance(
                spec_key=o.spec_key,
                appear_at_sec=i * order_interval,
                assigned=assigned,
                pickup=(o.pickup_lat, o.pickup_lon),
                dest=(o.dest_lat, o.dest_lon),
                business_key=o.business_key,
            )
        )

    rider_starts: Dict[int, LatLon] = {r.rider_id: (r.lat, r.lon) for r in snapshot.riders}
    by_rider: Dict[int, List[TimelineLeg]] = {}

    if not result.error and result.assignments:
        rider_cursor: Dict[int, LatLon] = dict(rider_starts)
        for a in result.assignments:
            rid = int(a["rider_id"])
            order = resolve_order(snapshot, a.get("order_id"))
            if order is None:
                continue
            start_pos = rider_cursor.get(rid, rider_starts.get(rid, (0.0, 0.0)))
            pickup = (order.pickup_lat, order.pickup_lon)
            dest = (order.dest_lat, order.dest_lon)
            pickup_path = path_from(start_pos, pickup, router.route(start_pos, pickup))
            delivery_path = path_from(pickup, dest, router.route(pickup, dest))
            pickup_m = router.path_length_m(pickup_path)
            delivery_m = router.path_length_m(delivery_path)
            label = str(a.get("rider_name") or _rider_label(snapshot, rid))
            by_rider.setdefault(rid, []).append(
                TimelineLeg(
                    spec_key=order.spec_key,
                    rider_id=rid,
                    rider_label=label,
                    pickup=pickup,
                    dest=dest,
                    pickup_path=pickup_path,
                    delivery_path=delivery_path,
                    start_sec=0.0,
                    end_sec=0.0,
                    path_length_m=pickup_m + delivery_m,
                    pickup_travel_sec=_travel_sec(pickup_m),
                    delivery_travel_sec=_travel_sec(delivery_m),
                )
            )
            rider_cursor[rid] = dest

    legs: List[TimelineLeg] = []
    last_end = arrival_phase_end

    for rid in sorted(by_rider.keys()):
        rider_clock = arrival_phase_end
        for lg in by_rider[rid]:
            appear = next(x for x in appearances if x.spec_key == lg.spec_key)
            leg_start = max(rider_clock, appear.appear_at_sec)
            leg_duration = (
                lg.pickup_travel_sec
                + lg.pickup_stop_sec
                + lg.delivery_travel_sec
                + lg.delivery_stop_sec
            )
            leg_end = leg_start + leg_duration
            legs.append(
                TimelineLeg(
                    spec_key=lg.spec_key,
                    rider_id=lg.rider_id,
                    rider_label=lg.rider_label,
                    pickup=lg.pickup,
                    dest=lg.dest,
                    pickup_path=lg.pickup_path,
                    delivery_path=lg.delivery_path,
                    start_sec=leg_start,
                    end_sec=leg_end,
                    path_length_m=lg.path_length_m,
                    pickup_travel_sec=lg.pickup_travel_sec,
                    delivery_travel_sec=lg.delivery_travel_sec,
                    pickup_stop_sec=lg.pickup_stop_sec,
                    delivery_stop_sec=lg.delivery_stop_sec,
                )
            )
            rider_clock = leg_end
            last_end = max(last_end, leg_end)

    computed_duration = last_end + TRAILING_BUFFER_SEC
    if duration_sec is not None:
        final_duration = max(duration_sec, computed_duration)
    else:
        final_duration = max(MIN_GIF_DURATION_SEC, computed_duration)
    final_duration = min(final_duration, MAX_GIF_DURATION_SEC)
    final_duration = max(final_duration, computed_duration)

    bounds = _compute_bounds(snapshot, legs)
    return DeliveryTimeline(
        duration_sec=final_duration,
        fps=fps,
        order_interval_sec=order_interval,
        arrival_phase_end_sec=arrival_phase_end,
        orders=appearances,
        legs=legs,
        assigned_spec_keys=assigned_keys,
        rider_starts=rider_starts,
        bounds=bounds,
        routing_warnings=router.warnings(),
    )


def _rider_label(snapshot: ScenarioSnapshot, rider_id: int) -> str:
    for r in snapshot.riders:
        if r.rider_id == rider_id:
            return r.spec_key
    return f"R{rider_id}"


def _compute_bounds(snapshot: ScenarioSnapshot, legs: List[TimelineLeg]) -> Dict[str, float]:
    lats = [snapshot.pool_center_lat]
    lons = [snapshot.pool_center_lon]
    for o in snapshot.orders:
        lats.extend([o.pickup_lat, o.dest_lat])
        lons.extend([o.pickup_lon, o.dest_lon])
    for r in snapshot.riders:
        lats.append(r.lat)
        lons.append(r.lon)
    for lg in legs:
        for path in (lg.pickup_path, lg.delivery_path):
            for lat, lon in path:
                lats.append(lat)
                lons.append(lon)
    pad = 0.004
    return {
        "min_lat": min(lats) - pad,
        "max_lat": max(lats) + pad,
        "min_lon": min(lons) - pad,
        "max_lon": max(lons) + pad,
    }


def position_on_path(path: List[LatLon], progress: float) -> LatLon:
    """progress 0..1 a lo largo de la polilínea."""
    if not path:
        return (0.0, 0.0)
    if len(path) == 1 or progress <= 0:
        return path[0]
    if progress >= 1:
        return path[-1]

    seg_lens = []
    total = 0.0
    for i in range(len(path) - 1):
        d = distance_meters(*path[i], *path[i + 1])
        seg_lens.append(d)
        total += d
    if total <= 0:
        return path[-1]

    target = progress * total
    acc = 0.0
    for i, d in enumerate(seg_lens):
        if acc + d >= target:
            t = (target - acc) / d if d > 0 else 1.0
            a, b = path[i], path[i + 1]
            return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        acc += d
    return path[-1]


def normalize_assignments_to_spec_keys(
    snapshot: ScenarioSnapshot,
    result: StrategyResult,
) -> StrategyResult:
    """
    Convierte order_id numéricos del API a spec_key del escenario.
    Necesario para local: el pipeline hace reset después y el snapshot cambia de IDs.
    """
    normalized: List[Dict[str, Any]] = []
    for a in result.assignments:
        row = dict(a)
        spec = None
        ref = row.get("order_id")
        if ref is not None:
            order = resolve_order(snapshot, ref)
            if order is not None:
                spec = order.spec_key
        if spec:
            row["order_id"] = spec
            row["spec_key"] = spec
        normalized.append(row)
    result.assignments = normalized
    return result


def path_prefix(path: List[LatLon], progress: float) -> List[LatLon]:
    """Subpolilínea de path para progress en [0, 1]."""
    if not path:
        return []
    if progress <= 0:
        return [path[0]]
    if progress >= 1 or len(path) == 1:
        return list(path)

    seg_lens: List[float] = []
    total = 0.0
    for i in range(len(path) - 1):
        d = distance_meters(*path[i], *path[i + 1])
        seg_lens.append(d)
        total += d
    if total <= 0:
        return [path[-1]]

    target = progress * total
    acc = 0.0
    out = [path[0]]
    for i, d in enumerate(seg_lens):
        if acc + d >= target:
            t = (target - acc) / d if d > 0 else 1.0
            a, b = path[i], path[i + 1]
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            return out
        out.append(path[i + 1])
        acc += d
    return list(path)


@dataclass
class RiderVisual:
    position: LatLon
    route_lines: List[List[LatLon]]
    phase: str


def rider_visual_at(
    timeline: DeliveryTimeline,
    rider_id: int,
    t_sec: float,
) -> RiderVisual:
    """Posición y polilíneas por calle (completas o parciales) para dibujar."""
    start = timeline.rider_starts.get(rider_id)
    if start is None:
        return RiderVisual((0.0, 0.0), [], "idle")

    my_legs = [lg for lg in timeline.legs if lg.rider_id == rider_id]
    if not my_legs:
        return RiderVisual(start, [], "idle")

    lines: List[List[LatLon]] = []
    for leg in my_legs:
        if t_sec < leg.start_sec:
            pos = lines[-1][-1] if lines else start
            return RiderVisual(pos, lines, "idle")
        if t_sec <= leg.end_sec:
            elapsed = t_sec - leg.start_sec
            pt = leg.pickup_travel_sec
            ps = leg.pickup_stop_sec
            dt = leg.delivery_travel_sec
            if elapsed <= pt:
                p = elapsed / pt if pt > 0 else 0.0
                seg = path_prefix(leg.pickup_path, p)
                if len(seg) >= 2:
                    lines.append(seg)
                pos = seg[-1] if seg else start
                return RiderVisual(pos, lines, "pickup")
            if elapsed <= pt + ps:
                pos = leg.pickup
                if len(leg.pickup_path) >= 2:
                    lines.append(list(leg.pickup_path))
                return RiderVisual(pos, lines, "at_pickup")
            rem = elapsed - pt - ps
            if rem <= dt:
                p = rem / dt if dt > 0 else 0.0
                if len(leg.pickup_path) >= 2:
                    lines.append(list(leg.pickup_path))
                seg = path_prefix(leg.delivery_path, p)
                if len(seg) >= 2:
                    lines.append(seg)
                pos = seg[-1] if seg else leg.dest
                return RiderVisual(pos, lines, "delivery")
            pos = leg.dest
            if len(leg.pickup_path) >= 2:
                lines.append(list(leg.pickup_path))
            if len(leg.delivery_path) >= 2:
                lines.append(list(leg.delivery_path))
            return RiderVisual(pos, lines, "delivered")
        if len(leg.pickup_path) >= 2:
            lines.append(list(leg.pickup_path))
        if len(leg.delivery_path) >= 2:
            lines.append(list(leg.delivery_path))

    last = my_legs[-1].dest
    return RiderVisual(last, lines, "done")


def rider_state_at(timeline: DeliveryTimeline, rider_id: int, t_sec: float) -> Tuple[LatLon, List[LatLon], str]:
    """Compat: delega en rider_visual_at."""
    vis = rider_visual_at(timeline, rider_id, t_sec)
    flat: List[LatLon] = []
    for line in vis.route_lines:
        if not flat:
            flat.extend(line)
        elif flat[-1] != line[0]:
            flat.extend(line)
        else:
            flat.extend(line[1:])
    return vis.position, flat, vis.phase


def visible_orders(timeline: DeliveryTimeline, t_sec: float) -> List[OrderAppearance]:
    return [o for o in timeline.orders if o.appear_at_sec <= t_sec]
