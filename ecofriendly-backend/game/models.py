"""Database models for the DinnerBits game API.

Gameplay runs locally in the browser; these models persist accounts, saves,
catalog data, completed orders, progression, and leaderboard statistics.
"""

import uuid

from django.core.validators import RegexValidator
from django.db import models

FLAVOR_FIELDS = ("salty", "sweet", "sour", "spicy", "bitter", "umami")

# Easy to type the same way on every keyboard, because nothing can recover a name.
validate_username = RegexValidator(
    r"\A[a-z0-9_-]{3,20}\Z",
    "Use 3 to 20 characters: letters from a to z, digits, hyphens, or underscores.",
)


class Player(models.Model):
    token = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # Opens the account without a password, so it must never be shown to other
    # players. Players without one are anonymous.
    username = models.CharField(
        max_length=20,
        unique=True,
        null=True,
        blank=True,
        validators=[validate_username],
    )
    display_name = models.CharField(max_length=64, default="Chef")
    created_at = models.DateTimeField(auto_now_add=True)
    last_seen = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.display_name} ({self.token})"


class PlayerProfile(models.Model):
    player = models.OneToOneField(
        Player, on_delete=models.CASCADE, related_name="profile"
    )
    coins = models.PositiveIntegerField(default=500)
    reputation = models.PositiveIntegerField(default=0)
    level = models.PositiveSmallIntegerField(default=1)
    stars = models.PositiveSmallIntegerField(default=1)
    total_served = models.PositiveIntegerField(default=0)
    total_earned = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.player.display_name} · level {self.level}"


class Restaurant(models.Model):
    player = models.OneToOneField(
        Player, on_delete=models.CASCADE, related_name="restaurant"
    )
    name = models.CharField(max_length=80, default="The Little Ladle")
    chef_name = models.CharField(max_length=64, default="Chef")
    level = models.PositiveSmallIntegerField(default=1)
    stars = models.PositiveSmallIntegerField(default=1)
    day = models.PositiveIntegerField(default=1)
    upgrades = models.JSONField(default=dict)
    employees = models.JSONField(default=dict)
    inventory = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class GameSave(models.Model):
    SLOT_CHOICES = (
        ("auto", "Autosave"),
        ("backup", "Backup"),
        ("manual", "Manual"),
    )
    player = models.ForeignKey(Player, on_delete=models.CASCADE, related_name="saves")
    slot = models.CharField(max_length=16, choices=SLOT_CHOICES, default="auto")
    version = models.PositiveIntegerField(default=3)
    payload = models.JSONField()
    checksum = models.CharField(max_length=64, blank=True)
    byte_size = models.PositiveIntegerField(default=0)
    # The device of a signed-in player that wrote this save.
    device = models.CharField(max_length=36, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["player", "slot"], name="unique_player_save_slot")
        ]
        ordering = ["slot"]

    def __str__(self):
        return f"{self.player.display_name} · {self.slot}"


class Ingredient(models.Model):
    key = models.SlugField(primary_key=True, max_length=48)
    name = models.CharField(max_length=64)
    category = models.CharField(max_length=32)
    shape = models.CharField(max_length=32)
    colors = models.JSONField(default=list)
    cost = models.PositiveSmallIntegerField(default=1)
    rarity = models.PositiveSmallIntegerField(default=1)
    unlock_level = models.PositiveSmallIntegerField(default=1)
    description = models.TextField(blank=True)
    note = models.TextField(blank=True)
    sustainable = models.BooleanField(default=False)

    class Meta:
        ordering = ["unlock_level", "name"]

    def __str__(self):
        return self.name


class FlavorProfile(models.Model):
    ingredient = models.OneToOneField(
        Ingredient, on_delete=models.CASCADE, related_name="flavor_profile"
    )
    salty = models.PositiveSmallIntegerField(default=0)
    sweet = models.PositiveSmallIntegerField(default=0)
    sour = models.PositiveSmallIntegerField(default=0)
    spicy = models.PositiveSmallIntegerField(default=0)
    bitter = models.PositiveSmallIntegerField(default=0)
    umami = models.PositiveSmallIntegerField(default=0)

    def as_dict(self):
        return {field: getattr(self, field) for field in FLAVOR_FIELDS}

    def __str__(self):
        return f"{self.ingredient.name} flavors"


class Customer(models.Model):
    key = models.SlugField(primary_key=True, max_length=48)
    name = models.CharField(max_length=64)
    title = models.CharField(max_length=64)
    description = models.TextField(blank=True)
    sprite = models.CharField(max_length=32, blank=True)
    patience = models.PositiveSmallIntegerField(default=90)
    difficulty = models.CharField(max_length=24, default="beginner")
    favorites = models.JSONField(default=list)
    disliked = models.JSONField(default=list)
    tolerance = models.SmallIntegerField(default=0)
    tip_multiplier = models.FloatField(default=1.0)
    unlock_level = models.PositiveSmallIntegerField(default=1)
    special = models.BooleanField(default=False)
    accent = models.CharField(max_length=16, blank=True)
    quote = models.TextField(blank=True)

    class Meta:
        ordering = ["unlock_level", "name"]

    def __str__(self):
        return f"{self.name}, {self.title}"


class CustomerPreference(models.Model):
    customer = models.ForeignKey(
        Customer, on_delete=models.CASCADE, related_name="preferences"
    )
    flavor = models.CharField(max_length=16)
    favorite = models.BooleanField(default=True)
    weight = models.FloatField(default=1.0)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["customer", "flavor"], name="unique_customer_flavor_preference"
            )
        ]


class Upgrade(models.Model):
    key = models.SlugField(primary_key=True, max_length=48)
    name = models.CharField(max_length=64)
    description = models.TextField(blank=True)
    effect_text = models.CharField(max_length=160, blank=True)
    base_cost = models.PositiveIntegerField(default=100)
    cost_growth = models.FloatField(default=1.6)
    max_level = models.PositiveSmallIntegerField(default=1)
    prerequisite_level = models.PositiveSmallIntegerField(default=1)
    icon = models.CharField(max_length=24, blank=True)

    class Meta:
        ordering = ["prerequisite_level", "base_cost", "name"]

    def __str__(self):
        return self.name

    def cost_for_level(self, level: int) -> int:
        return round(self.base_cost * (self.cost_growth ** level))


class PlayerUpgrade(models.Model):
    player = models.ForeignKey(
        Player, on_delete=models.CASCADE, related_name="upgrades"
    )
    upgrade = models.ForeignKey(Upgrade, on_delete=models.CASCADE)
    level = models.PositiveSmallIntegerField(default=1)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["player", "upgrade"], name="unique_player_upgrade"
            )
        ]


class Employee(models.Model):
    key = models.SlugField(primary_key=True, max_length=48)
    name = models.CharField(max_length=64)
    role = models.CharField(max_length=64)
    description = models.TextField(blank=True)
    ability = models.CharField(max_length=160, blank=True)
    hire_cost = models.PositiveIntegerField(default=100)
    base_salary = models.PositiveIntegerField(default=10)
    max_level = models.PositiveSmallIntegerField(default=3)
    prerequisite_level = models.PositiveSmallIntegerField(default=1)
    accent = models.CharField(max_length=16, blank=True)

    class Meta:
        ordering = ["prerequisite_level", "hire_cost"]

    def __str__(self):
        return f"{self.name}, {self.role}"


class Achievement(models.Model):
    key = models.SlugField(primary_key=True, max_length=48)
    name = models.CharField(max_length=64)
    description = models.TextField(blank=True)
    icon = models.CharField(max_length=24, blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class PlayerAchievement(models.Model):
    player = models.ForeignKey(
        Player, on_delete=models.CASCADE, related_name="achievements"
    )
    achievement = models.ForeignKey(Achievement, on_delete=models.CASCADE)
    unlocked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["player", "achievement"], name="unique_player_achievement"
            )
        ]


class IngredientStock(models.Model):
    player = models.ForeignKey(
        Player, on_delete=models.CASCADE, related_name="ingredient_stock"
    )
    ingredient = models.ForeignKey(Ingredient, on_delete=models.CASCADE)
    quantity = models.PositiveIntegerField(default=0)
    freshness = models.FloatField(default=100)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["player", "ingredient"], name="unique_player_ingredient"
            )
        ]


class Order(models.Model):
    player = models.ForeignKey(Player, on_delete=models.CASCADE, related_name="orders")
    client_order_id = models.CharField(max_length=80)
    customer = models.ForeignKey(
        Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name="orders"
    )
    customer_name = models.CharField(max_length=64, blank=True)
    day = models.PositiveIntegerField(default=1)
    target = models.JSONField(default=dict)
    server_score = models.PositiveSmallIntegerField(default=0)
    grade = models.CharField(max_length=16, default="terrible")
    coins_awarded = models.PositiveIntegerField(default=0)
    reputation_awarded = models.SmallIntegerField(default=0)
    patience_remaining = models.FloatField(default=0)
    patience_max = models.FloatField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["player", "client_order_id"], name="unique_player_client_order"
            )
        ]
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["player", "created_at"])]

    def __str__(self):
        return f"{self.client_order_id} · {self.customer_name} · {self.server_score}"


class OrderIngredient(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="ingredients")
    ingredient_key = models.CharField(max_length=48)
    name = models.CharField(max_length=64, blank=True)
    quantity = models.PositiveSmallIntegerField(default=1)
    freshness = models.FloatField(default=100)


class DishResult(models.Model):
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="dish")
    flavors = models.JSONField(default=dict)
    quality = models.FloatField(default=0)
    synergies = models.JSONField(default=list)
    conflicts = models.JSONField(default=list)
    feedback = models.TextField(blank=True)
    sustainable_count = models.PositiveSmallIntegerField(default=0)

    def __str__(self):
        return f"result for {self.order.client_order_id}"


class DailyReport(models.Model):
    player = models.ForeignKey(Player, on_delete=models.CASCADE, related_name="reports")
    day = models.PositiveIntegerField()
    revenue = models.IntegerField(default=0)
    expenses = models.IntegerField(default=0)
    profit = models.IntegerField(default=0)
    served = models.PositiveSmallIntegerField(default=0)
    payload = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["player", "day"], name="unique_player_day_report")
        ]
        ordering = ["-day"]

    def __str__(self):
        return f"Day {self.day} for {self.player.display_name}"