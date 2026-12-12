"""Deterministic, server-side flavor calculation for competitive records.

The browser runs the authoritative gameplay simulation locally. When completed
orders are synchronized, the server recalculates the dish's flavors and score
from the ingredient catalog instead of trusting a client-submitted score.
"""

from __future__ import annotations

from typing import Any

from .catalogs import FLAVOR_KEYS, SYNERGIES

QUANTITY_WEIGHTS = {1: 0.7, 2: 1.0, 3: 1.25}
BASE_GRADE_REPUTATION = {
    "perfect": 12,
    "great": 8,
    "good": 5,
    "meh": 1,
    "poor": -2,
    "terrible": -6,
}


def _clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


def _freshness_multiplier(freshness: float) -> float:
    return 0.85 + 0.15 * (_clamp(freshness, 0, 100) / 100)


def grade_for_score(score: int) -> str:
    if score >= 95:
        return "perfect"
    if score >= 80:
        return "great"
    if score >= 65:
        return "good"
    if score >= 45:
        return "meh"
    if score >= 25:
        return "poor"
    return "terrible"


def normalize_items(items: list[dict[str, Any]], ingredient_map: dict[str, dict]) -> list[dict]:
    if not isinstance(items, list) or not items:
        raise ValueError("A dish needs at least one ingredient.")
    if len(items) > 6:
        raise ValueError("A dish can hold at most six ingredients.")

    merged: dict[str, dict] = {}
    for item in items:
        if not isinstance(item, dict):
            raise ValueError("Invalid ingredient entry.")
        key = item.get("ingredient_id") or item.get("ingredientId")
        if not isinstance(key, str) or key not in ingredient_map:
            raise ValueError(f"Unknown ingredient: {key!r}")
        try:
            quantity = int(item.get("quantity", 1))
            freshness = float(item.get("freshness", 100))
        except (TypeError, ValueError) as exc:
            raise ValueError("Ingredient quantity and freshness must be numeric.") from exc
        quantity = max(1, min(3, quantity))
        freshness = _clamp(freshness, 0, 100)
        if key in merged:
            merged[key]["quantity"] = min(3, merged[key]["quantity"] + quantity)
            merged[key]["freshness"] = min(merged[key]["freshness"], freshness)
        else:
            merged[key] = {
                "ingredient_id": key,
                "quantity": quantity,
                "freshness": freshness,
            }
    return list(merged.values())[:6]


def validate_target(raw: Any) -> dict[str, dict[str, float]]:
    if not isinstance(raw, dict):
        raise ValueError("Target profile must be an object.")
    target: dict[str, dict[str, float]] = {}
    for flavor in FLAVOR_KEYS:
        range_data = raw.get(flavor, {"min": 0, "max": 1, "weight": 0.1})
        if not isinstance(range_data, dict):
            raise ValueError(f"Invalid target range for {flavor}.")
        try:
            minimum = float(range_data.get("min", 0))
            maximum = float(range_data.get("max", 1))
            weight = float(range_data.get("weight", 0.1))
        except (TypeError, ValueError) as exc:
            raise ValueError(f"Invalid numeric target range for {flavor}.") from exc
        if not (0 <= minimum <= maximum <= 5):
            raise ValueError(f"Target range for {flavor} must satisfy 0 <= min <= max <= 5.")
        if not (0 <= weight <= 5):
            raise ValueError(f"Target weight for {flavor} is out of range.")
        target[flavor] = {"min": minimum, "max": maximum, "weight": weight}
    if sum(range_data["weight"] for range_data in target.values()) <= 0:
        raise ValueError("Target profile has no weighted flavors.")
    return target


def calculate_dish(
    items: list[dict],
    ingredient_map: dict[str, dict],
    target: dict,
    customer,
    patience_remaining: float | None = None,
    patience_max: float | None = None,
) -> dict:
    normalized = normalize_items(items, ingredient_map)
    raw = {flavor: 0.0 for flavor in FLAVOR_KEYS}
    freshness_total = 0.0
    quantity_total = 0
    total_cost = 0
    rarity_total = 0
    sustainable_count = 0

    for item in normalized:
        ingredient = ingredient_map[item["ingredient_id"]]
        flavors = ingredient["flavors"]
        multiplier = QUANTITY_WEIGHTS[item["quantity"]] * _freshness_multiplier(item["freshness"])
        for flavor in FLAVOR_KEYS:
            raw[flavor] += flavors.get(flavor, 0) * multiplier
        freshness_total += item["freshness"] * item["quantity"]
        quantity_total += item["quantity"]
        total_cost += ingredient["cost"] * item["quantity"]
        rarity_total += ingredient["rarity"]
        if ingredient.get("sustainable"):
            sustainable_count += 1

    avg_freshness = freshness_total / quantity_total if quantity_total else 0
    present = {item["ingredient_id"] for item in normalized}
    synergies = []
    for first, second, bonus, label in SYNERGIES:
        if first in present and second in present:
            for flavor, value in bonus.items():
                raw[flavor] += value
            synergies.append({"label": label, "bonus": bonus})

    conflicts = []
    if raw["salty"] >= 4.5 and raw["sweet"] >= 1.5:
        raw["sweet"] -= 1
        conflicts.append("Salt Overload")
    if raw["spicy"] >= 4.6:
        if raw["umami"] >= 1.5:
            raw["umami"] -= 1
        elif raw["sweet"] >= 2:
            raw["sweet"] -= 1
        conflicts.append("Heat Overload")
    if raw["sour"] >= 4.6 and raw["umami"] >= 1.5:
        raw["umami"] -= 1
        conflicts.append("Sour Overload")
    if raw["bitter"] >= 3.8 and raw["sweet"] <= 1.3:
        raw["umami"] -= 1
        conflicts.append("Bitter Overload")
    if len(normalized) >= 6:
        for flavor in FLAVOR_KEYS:
            if raw[flavor] >= 3.4:
                raw[flavor] -= 1
        conflicts.append("Muddled Flavors")
    if sum(max(0, value) for value in raw.values()) > 21:
        highest = max(FLAVOR_KEYS, key=lambda flavor: raw[flavor])
        raw[highest] = max(0, raw[highest] - 1)
        conflicts.append("Overwhelming")

    flavors = {flavor: int(round(_clamp(raw[flavor], 0, 5))) for flavor in FLAVOR_KEYS}

    let_quality = 0.6 + (avg_freshness / 100) * 0.28
    let_quality += min(3, len(synergies)) * 0.035
    let_quality -= len(conflicts) * 0.045
    if len(normalized) == 1:
        let_quality -= 0.02
    if len(normalized) >= 5:
        let_quality -= (len(normalized) - 4) * 0.025
    sorted_flavors = sorted(flavors.values(), reverse=True)
    if sorted_flavors[0] >= 3 and sorted_flavors[0] - sorted_flavors[1] >= 2:
        let_quality += 0.02
    quality = round(_clamp(let_quality, 0.45, 1.1), 2)

    weight_sum = 0.0
    error_sum = 0.0
    coverage_penalty = 0.0
    deviations = {}
    for flavor in FLAVOR_KEYS:
        range_data = target[flavor]
        weight = range_data["weight"]
        midpoint = (range_data["min"] + range_data["max"]) / 2
        deviation = flavors[flavor] - midpoint
        deviations[flavor] = round(deviation, 3)
        if weight >= 0.6:
            error = abs(deviation)
        elif flavors[flavor] < range_data["min"]:
            error = range_data["min"] - flavors[flavor]
        elif flavors[flavor] > range_data["max"]:
            error = flavors[flavor] - range_data["max"]
        else:
            error = 0
        weight_sum += weight
        error_sum += error * weight
        if weight >= 1 and abs(deviation) >= 2:
            coverage_penalty += 12 if abs(deviation) >= 3 else 8

    raw_score = 100 * (1 - error_sum / (5 * weight_sum)) if weight_sum else 0
    base_score = int(round(_clamp(raw_score - coverage_penalty, 0, 100)))

    quality_bonus = int(round((quality - 0.85) * 22))
    favorite_bonus = 0
    for flavor in customer.favorites:
        if flavors.get(flavor, 0) >= 3:
            favorite_bonus += 2
    favorite_bonus = min(4, favorite_bonus)

    disliked_penalty = 0
    for flavor in customer.disliked:
        value = flavors.get(flavor, 0)
        if value >= 3:
            disliked_penalty -= 7
        elif value >= 2:
            disliked_penalty -= 3
    disliked_penalty = max(-10, disliked_penalty)

    eco_bonus = 2 if sustainable_count >= 2 else 0
    final_score = int(
        _clamp(
            base_score
            + quality_bonus
            + favorite_bonus
            + disliked_penalty
            + customer.tolerance
            + eco_bonus,
            0,
            100,
        )
    )
    if base_score >= 99 and final_score < 95:
        final_score = 95
    grade = grade_for_score(final_score)

    avg_rarity = rarity_total / len(normalized)
    difficulty_base = {"beginner": 4, "intermediate": 9, "advanced": 15}.get(
        customer.difficulty, 9
    )
    base_price = round(
        12 + total_cost * 0.75 + difficulty_base + avg_rarity * 2
    )
    score_mult = 0.5 + final_score / 100
    quality_mult = max(0.7, 0.92 + (quality - 0.85) * 0.45)
    remaining = (
        float(patience_remaining)
        if patience_remaining is not None
        else float(customer.patience)
    )
    maximum = (
        float(patience_max)
        if patience_max is not None
        else float(customer.patience)
    )
    patience_ratio = _clamp(remaining / max(1.0, maximum), 0, 1)
    patience_mult = 0.7 + patience_ratio * 0.45
    coins = round(
        base_price
        * score_mult
        * quality_mult
        * patience_mult
        * customer.tip_multiplier
    )
    perfect_bonus = round(base_price * 0.2) + 6 if final_score >= 95 else 0
    coins += perfect_bonus
    if final_score < 25:
        coins = 0
    elif final_score < 45:
        coins = round(coins * 0.55)

    reputation = BASE_GRADE_REPUTATION[grade]
    if customer.special and reputation > 0:
        reputation += 1

    dominant = max(FLAVOR_KEYS, key=lambda flavor: flavors[flavor])
    feedback = {
        "perfect": "Perfect! Exactly what I was craving.",
        "great": "Excellent. This is very close to the flavor I imagined.",
        "good": "Lovely dish. I would happily order it again.",
        "meh": "It is fine, but it does not quite hit the craving.",
        "poor": "This misses the mark for me, I am afraid.",
        "terrible": "I cannot eat this. The flavors are overwhelming.",
    }[grade]

    return {
        "flavors": flavors,
        "dominant_flavor": dominant,
        "quality": quality,
        "synergies": synergies,
        "conflicts": conflicts,
        "score": final_score,
        "base_score": base_score,
        "grade": grade,
        "coins": int(coins),
        "reputation": int(reputation),
        "feedback": feedback,
        "sustainable_count": sustainable_count,
        "deviations": deviations,
        "target": target,
    }