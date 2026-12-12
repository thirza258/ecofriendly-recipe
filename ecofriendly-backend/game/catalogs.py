"""Static game configuration and catalog loading.

The canonical gameplay data is shared with the frontend's domain module. The
JSON fixture under game/data is generated from that module so both sides use
the same ingredients, customers, upgrades, and achievements.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path


DATA_PATH = Path(__file__).resolve().parent / "data" / "catalogs.json"

FLAVOR_KEYS = ("salty", "sweet", "sour", "spicy", "bitter", "umami")

FLAVORS = [
    {
        "key": "salty",
        "label": "Salty",
        "color": "#a5d8ef",
        "description": "The clean, mouth-watering pull of salt.",
    },
    {
        "key": "sweet",
        "label": "Sweet",
        "color": "#ffb3cf",
        "description": "The round, comforting warmth of sugar and fruit.",
    },
    {
        "key": "sour",
        "label": "Sour",
        "color": "#ffe36e",
        "description": "The bright snap of acid that cuts through richness.",
    },
    {
        "key": "spicy",
        "label": "Spicy",
        "color": "#ff7a59",
        "description": "The lively burn of chilies and pepper.",
    },
    {
        "key": "bitter",
        "label": "Bitter",
        "color": "#9ccc80",
        "description": "The green, roasted, grown-up edge of leaves and char.",
    },
    {
        "key": "umami",
        "label": "Umami",
        "color": "#c49bdd",
        "description": "The deep, satisfying savoriness of the sea and aged sauces.",
    },
]

GAME_CONFIG = {
    "base_seats": 8,
    "base_cooking_stations": 2,
    "starting_coins": 500,
    "open_minute": 480,
    "last_seating_minute": 1230,
    "close_minute": 1320,
    "minutes_per_second": 2,
    "max_ingredients_per_dish": 6,
    "max_quantity_per_ingredient": 3,
    "save_version": 3,
    "day_length_minutes": 840,
    "levels": [
        {"level": 1, "title": "Tiny Kitchen", "reputation": 0},
        {"level": 2, "title": "Cozy Restaurant", "reputation": 55},
        {"level": 3, "title": "Neighborhood Favorite", "reputation": 150},
        {"level": 4, "title": "Popular Bistro", "reputation": 300},
        {"level": 5, "title": "Gourmet Kitchen", "reputation": 500},
        {"level": 6, "title": "Famous Restaurant", "reputation": 750},
        {"level": 7, "title": "Master Chef", "reputation": 1050},
        {"level": 8, "title": "Culinary Legend", "reputation": 1400},
    ],
    "star_thresholds": [0, 100, 280, 520, 800],
    "difficulties": {
        "cozy": {"patience": 1.3, "spawn": 1.18, "reward": 1.0},
        "classic": {"patience": 1.0, "spawn": 1.0, "reward": 1.0},
        "chaotic": {"patience": 0.8, "spawn": 0.82, "reward": 1.1},
    },
}

SYNERGIES = [
    ("fish", "lemon", {"umami": 1, "sour": 1}, "Sea Breeze"),
    ("fish", "soy_sauce", {"umami": 1}, "Deep Tide"),
    ("chili", "honey", {"sweet": 1, "spicy": -1}, "Sweet Ember"),
    ("tomato", "garlic", {"umami": 1, "sweet": 1}, "Garden Glow"),
    ("lemon", "honey", {"sour": 1, "sweet": 1}, "Honeyed Lemon"),
    ("mushroom", "soy_sauce", {"umami": 1}, "Forest & Soy"),
    ("coconut_milk", "chili", {"spicy": -1, "sweet": 1}, "Calm Curry"),
    ("shrimp", "garlic", {"umami": 1, "salty": 1}, "Shrimp Scampi"),
    ("tomato", "basil", {"umami": 1, "bitter": -1}, "Summer Garden"),
    ("beef", "black_pepper", {"umami": 1}, "Pepper Steak"),
    ("miso", "kombu", {"umami": 2, "salty": -1}, "Tidal Miso"),
    ("truffle", "mushroom", {"umami": 1}, "Midnight Forest"),
    ("dark_chocolate", "chili", {"bitter": -1, "sweet": 1}, "Mayan Ember"),
    ("brie", "honey", {"sweet": 1, "umami": 1}, "Golden Brie"),
    ("mango", "lime", {"sweet": 1, "sour": -1}, "Tropic Spark"),
    ("ginger", "honey", {"spicy": -1, "sweet": 1}, "Warm Hearth"),
    ("aged_vinegar", "honey", {"sour": 1, "sweet": 1}, "Sweet & Sharp"),
    ("saffron", "butter", {"sweet": 1, "bitter": -1}, "Golden Hour"),
    ("salmon", "lemon", {"umami": 1, "sour": 1}, "Riverlight"),
    ("spinach", "butter", {"bitter": -1, "umami": 1}, "Silken Greens"),
]


@lru_cache(maxsize=1)
def load_catalogs() -> dict:
    with DATA_PATH.open(encoding="utf-8") as handle:
        return json.load(handle)


def get_config() -> dict:
    return {
        "game": GAME_CONFIG,
        "flavors": FLAVORS,
        "synergies": [
            {
                "ingredients": [first, second],
                "bonus": bonus,
                "label": label,
            }
            for first, second, bonus, label in SYNERGIES
        ],
        "achievements": load_catalogs().get("achievements", []),
        "employees": load_catalogs().get("employees", []),
    }
