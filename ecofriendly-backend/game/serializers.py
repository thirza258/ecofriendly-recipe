"""API serializers and request validation."""

from __future__ import annotations

import hashlib
import json
import unicodedata

from rest_framework import serializers

from .models import (
    Achievement,
    Customer,
    DishResult,
    Employee,
    FlavorProfile,
    GameSave,
    Ingredient,
    Order,
    OrderIngredient,
    Player,
    PlayerProfile,
    PlayerUpgrade,
    Upgrade,
    validate_username,
)


class FlavorProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = FlavorProfile
        fields = ["salty", "sweet", "sour", "spicy", "bitter", "umami"]


class IngredientSerializer(serializers.ModelSerializer):
    flavors = FlavorProfileSerializer(source="flavor_profile", read_only=True)

    class Meta:
        model = Ingredient
        fields = [
            "key",
            "name",
            "category",
            "shape",
            "colors",
            "flavors",
            "cost",
            "rarity",
            "unlock_level",
            "description",
            "note",
            "sustainable",
        ]


class CustomerSerializer(serializers.ModelSerializer):
    favorites = serializers.JSONField()
    disliked = serializers.JSONField()

    class Meta:
        model = Customer
        fields = [
            "key",
            "name",
            "title",
            "description",
            "sprite",
            "patience",
            "difficulty",
            "favorites",
            "disliked",
            "tolerance",
            "tip_multiplier",
            "unlock_level",
            "special",
            "accent",
            "quote",
        ]


class UpgradeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Upgrade
        fields = [
            "key",
            "name",
            "description",
            "effect_text",
            "base_cost",
            "cost_growth",
            "max_level",
            "prerequisite_level",
            "icon",
        ]


class EmployeeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Employee
        fields = [
            "key",
            "name",
            "role",
            "description",
            "ability",
            "hire_cost",
            "base_salary",
            "max_level",
            "prerequisite_level",
            "accent",
        ]


class AchievementSerializer(serializers.ModelSerializer):
    """Expects the keys the player has unlocked as `unlocked` in the context."""

    unlocked = serializers.SerializerMethodField()

    class Meta:
        model = Achievement
        fields = ["key", "name", "description", "icon", "unlocked"]

    def get_unlocked(self, obj) -> bool:
        return obj.key in self.context["unlocked"]


class UsernameSerializer(serializers.Serializer):
    """Reads a username the way it is stored: "Ｒｏｗａｎ" and " ROWAN " are both rowan."""

    username = serializers.CharField(max_length=100)

    def validate_username(self, value):
        username = unicodedata.normalize("NFKC", value).strip().lower()
        validate_username(username)
        return username


class SaveSerializer(serializers.Serializer):
    SLOT_CHOICES = ("auto", "backup", "manual")

    slot = serializers.ChoiceField(choices=SLOT_CHOICES, default="auto")
    version = serializers.IntegerField(min_value=1, max_value=99, default=3)
    payload = serializers.JSONField()
    # Sent by signed-in players: who is writing, and the checksum of the save it replaces.
    device = serializers.CharField(max_length=36, allow_blank=True, default="")
    base = serializers.CharField(max_length=64, allow_blank=True, default="")

    def validate_payload(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Save payload must be a JSON object.")
        for required in ("day", "timeMinute", "coins", "inventory", "customers", "slots"):
            if required not in value:
                raise serializers.ValidationError(
                    f"Save payload is missing required field: {required}"
                )
        encoded = json.dumps(value, separators=(",", ":"), sort_keys=True)
        if len(encoded.encode("utf-8")) > 2_000_000:
            raise serializers.ValidationError("Save payload is too large (2 MB limit).")
        return value

    def validate(self, attrs):
        payload_json = json.dumps(
            attrs["payload"], separators=(",", ":"), sort_keys=True
        )
        attrs["checksum"] = hashlib.sha256(payload_json.encode("utf-8")).hexdigest()
        attrs["byte_size"] = len(payload_json.encode("utf-8"))
        return attrs


class OrderIngredientInputSerializer(serializers.Serializer):
    ingredient_id = serializers.CharField(max_length=48)
    quantity = serializers.IntegerField(min_value=1, max_value=3, default=1)
    freshness = serializers.FloatField(min_value=0, max_value=100, default=100)


class OrderInputSerializer(serializers.Serializer):
    client_order_id = serializers.CharField(max_length=80)
    customer_key = serializers.SlugField(max_length=48)
    day = serializers.IntegerField(min_value=1, max_value=100000)
    target = serializers.JSONField()
    ingredients = OrderIngredientInputSerializer(many=True)
    patience_remaining = serializers.FloatField(min_value=0, required=False, default=0)
    patience_max = serializers.FloatField(min_value=1, required=False, default=1)
    riddle = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_ingredients(self, value):
        if not value:
            raise serializers.ValidationError("A served dish needs ingredients.")
        if len(value) > 6:
            raise serializers.ValidationError("A dish can hold at most six ingredients.")
        return value


class OrderIngredientSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderIngredient
        fields = ["ingredient_key", "name", "quantity", "freshness"]


class DishResultSerializer(serializers.ModelSerializer):
    class Meta:
        model = DishResult
        fields = ["flavors", "quality", "synergies", "conflicts", "feedback", "sustainable_count"]


class OrderSerializer(serializers.ModelSerializer):
    ingredients = OrderIngredientSerializer(many=True, read_only=True)
    dish = DishResultSerializer(read_only=True)

    class Meta:
        model = Order
        fields = [
            "client_order_id",
            "customer_name",
            "day",
            "target",
            "server_score",
            "grade",
            "coins_awarded",
            "reputation_awarded",
            "patience_remaining",
            "patience_max",
            "created_at",
            "ingredients",
            "dish",
        ]


class PlayerProfileSerializer(serializers.ModelSerializer):
    player_id = serializers.UUIDField(source="player.token", read_only=True)
    display_name = serializers.CharField(source="player.display_name", read_only=True)

    class Meta:
        model = PlayerProfile
        fields = [
            "player_id",
            "display_name",
            "coins",
            "reputation",
            "level",
            "stars",
            "total_served",
            "total_earned",
            "updated_at",
        ]


class PlayerUpgradeSerializer(serializers.ModelSerializer):
    upgrade_key = serializers.CharField(source="upgrade.key", read_only=True)
    cost_next = serializers.SerializerMethodField()

    class Meta:
        model = PlayerUpgrade
        fields = ["upgrade_key", "level", "cost_next"]

    def get_cost_next(self, obj) -> int | None:
        if obj.level >= obj.upgrade.max_level:
            return None
        return obj.upgrade.cost_for_level(obj.level)


class PurchaseInputSerializer(serializers.Serializer):
    upgrade_key = serializers.SlugField(max_length=48)


class PlayerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Player
        fields = ["token", "username", "display_name", "created_at", "last_seen"]
        read_only_fields = fields


class DailyReportInputSerializer(serializers.Serializer):
    day = serializers.IntegerField(min_value=1, max_value=100000)
    revenue = serializers.IntegerField(default=0)
    expenses = serializers.IntegerField(default=0)
    profit = serializers.IntegerField(default=0)
    served = serializers.IntegerField(min_value=0, default=0)
    payload = serializers.JSONField(required=False, default=dict)

    def validate_payload(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Report payload must be an object.")
        return value


class SaveEnvelopeSerializer(serializers.ModelSerializer):
    saved_at = serializers.DateTimeField(source="updated_at", read_only=True)
    game = serializers.JSONField(source="payload", read_only=True)

    class Meta:
        model = GameSave
        fields = ["slot", "version", "game", "saved_at", "checksum", "byte_size", "device"]