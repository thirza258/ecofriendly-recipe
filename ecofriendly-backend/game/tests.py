"""API and server-side flavor engine tests for DinnerBits."""

from __future__ import annotations

import uuid

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .flavor_engine import calculate_dish, grade_for_score, validate_target
from .models import (
    Customer,
    DailyReport,
    GameSave,
    Ingredient,
    Order,
    Player,
    PlayerProfile,
    PlayerUpgrade,
)


def target_profile(**overrides):
    target = {
        "salty": {"min": 0, "max": 1, "weight": 0.1},
        "sweet": {"min": 0, "max": 1, "weight": 0.1},
        "sour": {"min": 0, "max": 1, "weight": 0.1},
        "spicy": {"min": 3, "max": 5, "weight": 1.65},
        "bitter": {"min": 0, "max": 1, "weight": 0.1},
        "umami": {"min": 3, "max": 5, "weight": 1.5},
    }
    target.update(overrides)
    return target


def save_payload(coins=500, level=1, reputation=0):
    return {
        "day": 1,
        "timeMinute": 480,
        "coins": coins,
        "level": level,
        "reputation": reputation,
        "stars": 1,
        "chefName": "Test Chef",
        "restaurantName": "The Test Kitchen",
        "inventory": {"fish": {"quantity": 5, "freshness": 95}},
        "customers": [],
        "slots": [],
        "upgrades": {},
        "employees": {},
        "stats": {"served": 0, "totalCoinsEarned": 0},
        "achievements": [],
    }


class CatalogTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_game", verbosity=0)

    def setUp(self):
        self.client = APIClient()

    def test_health_is_public(self):
        response = self.client.get("/api/v1/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "ok")

    def test_config_is_public_and_has_flavors(self):
        response = self.client.get("/api/v1/game/config/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["flavors"]), 6)
        self.assertEqual(response.data["game"]["base_seats"], 8)
        self.assertIn("synergies", response.data)

    def test_catalogs_are_seeded_and_public(self):
        ingredients = self.client.get("/api/v1/game/ingredients/")
        customers = self.client.get("/api/v1/game/customers/")
        upgrades = self.client.get("/api/v1/game/upgrades/")
        employees = self.client.get("/api/v1/game/employees/")
        achievements = self.client.get("/api/v1/game/achievements/")
        self.assertEqual(ingredients.status_code, 200)
        self.assertEqual(len(ingredients.data), 39)
        self.assertEqual(ingredients.data[0]["flavors"]["umami"], 0)
        self.assertEqual(len(customers.data), 10)
        # Upgrades require a player for purchased state, so this is 401.
        self.assertEqual(upgrades.status_code, 401)
        self.assertEqual(employees.status_code, 200)
        self.assertEqual(len(employees.data), 5)
        self.assertEqual(achievements.status_code, 401)


class AuthenticationTest(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_missing_token_is_rejected(self):
        response = self.client.get("/api/v1/game/progression/")
        self.assertEqual(response.status_code, 401)

    def test_invalid_token_is_rejected(self):
        self.client.credentials(HTTP_X_PLAYER_TOKEN="not-a-uuid")
        response = self.client.get("/api/v1/game/progression/")
        self.assertEqual(response.status_code, 401)

    def test_token_creates_player_profile(self):
        token = str(uuid.uuid4())
        self.client.credentials(HTTP_X_PLAYER_TOKEN=token)
        response = self.client.get("/api/v1/game/progression/")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(Player.objects.filter(pk=token).exists())
        self.assertTrue(PlayerProfile.objects.filter(player_id=token).exists())


class SaveTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_game", verbosity=0)

    def setUp(self):
        self.client = APIClient()
        self.token = str(uuid.uuid4())
        self.other_token = str(uuid.uuid4())
        self.client.credentials(HTTP_X_PLAYER_TOKEN=self.token)

    def test_save_round_trip_and_checksum(self):
        response = self.client.post(
            "/api/v1/game/save/",
            {"slot": "auto", "version": 3, "payload": save_payload()},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(response.data["checksum"]), 64)
        self.assertGreater(response.data["byte_size"], 0)

        loaded = self.client.get("/api/v1/game/save/?slot=auto")
        self.assertEqual(loaded.status_code, 200)
        self.assertEqual(loaded.data["game"]["chefName"], "Test Chef")
        profile = PlayerProfile.objects.get(player_id=self.token)
        self.assertEqual(profile.coins, 500)

    def test_saves_are_scoped_to_player(self):
        self.client.post(
            "/api/v1/game/save/",
            {"slot": "auto", "version": 3, "payload": save_payload()},
            format="json",
        )
        self.client.credentials(HTTP_X_PLAYER_TOKEN=self.other_token)
        response = self.client.get("/api/v1/game/save/?slot=auto")
        self.assertEqual(response.status_code, 404)

    def test_save_rejects_missing_required_fields(self):
        response = self.client.post(
            "/api/v1/game/save/",
            {"slot": "auto", "version": 3, "payload": {"day": 1}},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_save_syncs_inventory_and_profile(self):
        payload = save_payload(coins=723, level=2, reputation=61)
        payload["inventory"] = {
            "fish": {"quantity": 4, "freshness": 86},
            "chili": {"quantity": 9, "freshness": 91},
        }
        response = self.client.post(
            "/api/v1/game/save/",
            {"slot": "auto", "version": 3, "payload": payload},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        profile = PlayerProfile.objects.get(player_id=self.token)
        self.assertEqual(profile.coins, 723)
        self.assertEqual(profile.level, 2)
        self.assertEqual(profile.reputation, 61)
        stock = profile.player.ingredient_stock.get(ingredient_id="fish")
        self.assertEqual(stock.quantity, 4)

    def test_unknown_slot_returns_400(self):
        response = self.client.get("/api/v1/game/save/?slot=nope")
        self.assertEqual(response.status_code, 400)


class OrderTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_game", verbosity=0)

    def setUp(self):
        self.client = APIClient()
        self.token = str(uuid.uuid4())
        self.client.credentials(HTTP_X_PLAYER_TOKEN=self.token)
        self.order_payload = {
            "client_order_id": "served_test_1",
            "customer_key": "spice_enzo",
            "day": 1,
            "target": target_profile(),
            "ingredients": [
                {"ingredient_id": "chili", "quantity": 2, "freshness": 100},
                {"ingredient_id": "garlic", "quantity": 1, "freshness": 100},
                {"ingredient_id": "soy_sauce", "quantity": 1, "freshness": 100},
            ],
            "patience_remaining": 80,
            "patience_max": 85,
        }

    def test_order_is_recorded_with_server_computed_score(self):
        response = self.client.post(
            "/api/v1/game/orders/", self.order_payload, format="json"
        )
        self.assertEqual(response.status_code, 201)
        self.assertGreater(response.data["server_score"], 0)
        self.assertEqual(response.data["grade"], grade_for_score(response.data["server_score"]))
        self.assertEqual(len(response.data["ingredients"]), 3)
        self.assertIn("flavors", response.data["dish"])
        order = Order.objects.get(player_id=self.token)
        self.assertEqual(order.client_order_id, "served_test_1")

    def test_order_is_idempotent(self):
        first = self.client.post("/api/v1/game/orders/", self.order_payload, format="json")
        second = self.client.post("/api/v1/game/orders/", self.order_payload, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(Order.objects.filter(player_id=self.token).count(), 1)

    def test_order_rejects_unknown_ingredient(self):
        self.order_payload["ingredients"].append(
            {"ingredient_id": "moon_cheese", "quantity": 1, "freshness": 100}
        )
        response = self.client.post(
            "/api/v1/game/orders/", self.order_payload, format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Order.objects.count(), 0)

    def test_order_updates_profile_statistics(self):
        self.client.post("/api/v1/game/orders/", self.order_payload, format="json")
        profile = PlayerProfile.objects.get(player_id=self.token)
        self.assertEqual(profile.total_served, 1)
        self.assertGreater(profile.total_earned, 0)
        stats = self.client.get("/api/v1/game/statistics/")
        self.assertEqual(stats.data["orders"]["orders"], 1)
        self.assertGreaterEqual(stats.data["orders"]["average_score"], 0)

    def test_order_history_is_scoped(self):
        self.client.post("/api/v1/game/orders/", self.order_payload, format="json")
        other_token = str(uuid.uuid4())
        self.client.credentials(HTTP_X_PLAYER_TOKEN=other_token)
        history = self.client.get("/api/v1/game/orders/history/")
        self.assertEqual(history.status_code, 200)
        self.assertEqual(history.data, [])

    def test_invalid_target_is_rejected(self):
        self.order_payload["target"]["spicy"] = {"min": 7, "max": 2, "weight": 1}
        response = self.client.post(
            "/api/v1/game/orders/", self.order_payload, format="json"
        )
        self.assertEqual(response.status_code, 400)


class UpgradeTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_game", verbosity=0)

    def setUp(self):
        self.client = APIClient()
        self.token = str(uuid.uuid4())
        self.client.credentials(HTTP_X_PLAYER_TOKEN=self.token)
        self.client.post(
            "/api/v1/game/save/",
            {"slot": "auto", "version": 3, "payload": save_payload(coins=500)},
            format="json",
        )

    def test_purchase_deducts_coins_and_tracks_level(self):
        response = self.client.post(
            "/api/v1/game/upgrades/purchase/",
            {"upgrade_key": "better_stove"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["purchased_level"], 1)
        self.assertEqual(response.data["coins"], 220)
        self.assertTrue(
            PlayerUpgrade.objects.filter(
                player_id=self.token, upgrade_id="better_stove", level=1
            ).exists()
        )

    def test_insufficient_coins_is_rejected_atomically(self):
        self.client.post(
            "/api/v1/game/save/",
            {"slot": "auto", "version": 3, "payload": save_payload(coins=50)},
            format="json",
        )
        response = self.client.post(
            "/api/v1/game/upgrades/purchase/",
            {"upgrade_key": "better_stove"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(PlayerUpgrade.objects.filter(player_id=self.token).exists())
        self.assertEqual(PlayerProfile.objects.get(player_id=self.token).coins, 50)

    def test_locked_upgrade_requires_level(self):
        self.client.post(
            "/api/v1/game/save/",
            {"slot": "auto", "version": 3, "payload": save_payload(coins=5000, level=1)},
            format="json",
        )
        response = self.client.post(
            "/api/v1/game/upgrades/purchase/",
            {"upgrade_key": "decoration"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)


class LeaderboardTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_game", verbosity=0)

    def setUp(self):
        self.client = APIClient()
        self.token_a = str(uuid.uuid4())
        self.token_b = str(uuid.uuid4())

    def _submit(self, token, client_order_id, score_ingredients):
        self.client.credentials(HTTP_X_PLAYER_TOKEN=token)
        payload = {
            "client_order_id": client_order_id,
            "customer_key": "spice_enzo",
            "day": 1,
            "target": target_profile(),
            "ingredients": score_ingredients,
            "patience_remaining": 80,
            "patience_max": 85,
        }
        response = self.client.post("/api/v1/game/orders/", payload, format="json")
        self.assertEqual(response.status_code, 201)
        return response.data

    def test_leaderboard_uses_server_scores(self):
        self._submit(
            self.token_a,
            "a1",
            [
                {"ingredient_id": "chili", "quantity": 2, "freshness": 100},
                {"ingredient_id": "garlic", "quantity": 1, "freshness": 100},
                {"ingredient_id": "soy_sauce", "quantity": 1, "freshness": 100},
            ],
        )
        self._submit(
            self.token_b,
            "b1",
            [{"ingredient_id": "sugar", "quantity": 1, "freshness": 100}],
        )
        response = self.client.get("/api/v1/game/leaderboard/")
        self.assertEqual(response.status_code, 200)
        board = response.data["leaderboard"]
        self.assertEqual(len(board), 2)
        self.assertGreaterEqual(board[0]["average_score"], board[1]["average_score"])

    def test_leaderboard_is_public(self):
        response = self.client.get("/api/v1/game/leaderboard/")
        self.assertEqual(response.status_code, 200)


class ReportTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_game", verbosity=0)

    def setUp(self):
        self.client = APIClient()
        self.token = str(uuid.uuid4())
        self.client.credentials(HTTP_X_PLAYER_TOKEN=self.token)

    def test_report_upsert_and_list(self):
        payload = {
            "day": 1,
            "revenue": 120,
            "expenses": 30,
            "profit": 90,
            "served": 3,
            "payload": {"notes": ["Good day"]},
        }
        first = self.client.post("/api/v1/game/reports/", payload, format="json")
        second = self.client.post("/api/v1/game/reports/", payload, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(DailyReport.objects.filter(player_id=self.token).count(), 1)
        listing = self.client.get("/api/v1/game/reports/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["reports"][0]["profit"], 90)


class FlavorEngineTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_game", verbosity=0)

    def _ingredient_map(self):
        ingredient_map = {}
        for ingredient in Ingredient.objects.select_related("flavor_profile"):
            ingredient_map[ingredient.key] = {
                "flavors": ingredient.flavor_profile.as_dict(),
                "cost": ingredient.cost,
                "rarity": ingredient.rarity,
                "sustainable": ingredient.sustainable,
            }
        return ingredient_map

    def test_calculation_is_deterministic(self):
        customer = Customer.objects.get(pk="spice_enzo")
        target = validate_target(target_profile())
        items = [
            {"ingredient_id": "chili", "quantity": 2, "freshness": 100},
            {"ingredient_id": "garlic", "quantity": 1, "freshness": 100},
        ]
        first = calculate_dish(items, self._ingredient_map(), target, customer)
        second = calculate_dish(items, self._ingredient_map(), target, customer)
        self.assertEqual(first, second)
        self.assertGreater(first["score"], 0)

    def test_empty_recipe_is_rejected(self):
        customer = Customer.objects.get(pk="grandma_mabel")
        with self.assertRaises(ValueError):
            calculate_dish([], self._ingredient_map(), validate_target(target_profile()), customer)

    def test_target_validation(self):
        with self.assertRaises(ValueError):
            validate_target({"spicy": {"min": 4, "max": 2, "weight": 1}})
        with self.assertRaises(ValueError):
            validate_target({"spicy": {"min": 3, "max": 5, "weight": -1}})

    def test_grade_thresholds(self):
        self.assertEqual(grade_for_score(95), "perfect")
        self.assertEqual(grade_for_score(80), "great")
        self.assertEqual(grade_for_score(65), "good")
        self.assertEqual(grade_for_score(45), "meh")
        self.assertEqual(grade_for_score(25), "poor")
        self.assertEqual(grade_for_score(0), "terrible")