"""DinnerBits game API views."""

from __future__ import annotations

from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, F, Max, Q, Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle
from rest_framework.views import APIView

from .catalogs import FLAVORS, GAME_CONFIG, get_config, load_catalogs
from .flavor_engine import calculate_dish, grade_for_score, validate_target
from .models import (
    Achievement,
    Customer,
    DailyReport,
    DishResult,
    Employee,
    GameSave,
    Ingredient,
    IngredientStock,
    Order,
    OrderIngredient,
    Player,
    PlayerAchievement,
    PlayerProfile,
    PlayerUpgrade,
    Upgrade,
)
from .permissions import PlayerView
from .serializers import (
    AchievementSerializer,
    CustomerSerializer,
    DailyReportInputSerializer,
    EmployeeSerializer,
    IngredientSerializer,
    OrderInputSerializer,
    OrderSerializer,
    PlayerProfileSerializer,
    PlayerSerializer,
    PurchaseInputSerializer,
    SaveEnvelopeSerializer,
    SaveSerializer,
    UpgradeSerializer,
    UsernameSerializer,
)

class PublicView(APIView):
    """Catalog and health endpoints that do not require a player token."""

    permission_classes = []


LEVELS = GAME_CONFIG["levels"]
STAR_THRESHOLDS = GAME_CONFIG["star_thresholds"]


def level_for_reputation(reputation: int) -> int:
    level = 1
    for entry in LEVELS:
        if reputation >= entry["reputation"]:
            level = entry["level"]
    return level


def stars_for_reputation(reputation: int) -> int:
    stars = 1
    for index, threshold in enumerate(STAR_THRESHOLDS):
        if reputation >= threshold:
            stars = index + 1
    return min(5, stars)


def _safe_int(value, fallback=0):
    try:
        return int(value)
    except (TypeError, ValueError):
        return fallback


def _safe_float(value, fallback=0.0):
    try:
        return float(value)
    except (TypeError, ValueError):
        return fallback


def sync_save_snapshot(player, profile, restaurant, payload: dict) -> None:
    """Mirror the important save fields into queryable profile tables."""
    player.display_name = str(payload.get("chefName") or player.display_name)[:64]
    player.save(update_fields=["display_name"])

    restaurant.name = str(payload.get("restaurantName") or restaurant.name)[:80]
    restaurant.chef_name = player.display_name
    restaurant.level = max(1, min(8, _safe_int(payload.get("level"), 1)))
    restaurant.stars = max(1, min(5, _safe_int(payload.get("stars"), 1)))
    restaurant.day = max(1, _safe_int(payload.get("day"), 1))
    if isinstance(payload.get("upgrades"), dict):
        restaurant.upgrades = payload["upgrades"]
    if isinstance(payload.get("employees"), dict):
        restaurant.employees = payload["employees"]
    if isinstance(payload.get("inventory"), dict):
        restaurant.inventory = payload["inventory"]
    restaurant.save()

    profile.coins = max(0, _safe_int(payload.get("coins"), profile.coins))
    profile.reputation = max(0, _safe_int(payload.get("reputation"), profile.reputation))
    profile.level = max(1, min(8, _safe_int(payload.get("level"), profile.level)))
    profile.stars = max(1, min(5, _safe_int(payload.get("stars"), profile.stars)))
    stats = payload.get("stats") if isinstance(payload.get("stats"), dict) else {}
    profile.total_served = max(
        0, _safe_int(stats.get("served"), profile.total_served)
    )
    profile.total_earned = max(
        0, _safe_int(stats.get("totalCoinsEarned"), profile.total_earned)
    )
    profile.save()

    inventory = payload.get("inventory")
    if isinstance(inventory, dict):
        known = set(Ingredient.objects.values_list("key", flat=True))
        for ingredient_key, stock in inventory.items():
            if ingredient_key not in known or not isinstance(stock, dict):
                continue
            quantity = max(0, _safe_int(stock.get("quantity"), 0))
            freshness = max(0.0, min(100.0, _safe_float(stock.get("freshness"), 100)))
            IngredientStock.objects.update_or_create(
                player=player,
                ingredient_id=ingredient_key,
                defaults={"quantity": quantity, "freshness": freshness},
            )

    achievement_ids = payload.get("achievements")
    if isinstance(achievement_ids, list):
        valid = Achievement.objects.filter(key__in=achievement_ids)
        for achievement in valid:
            PlayerAchievement.objects.get_or_create(
                player=player, achievement=achievement
            )


class HealthView(PublicView):

    def get(self, request):
        return Response(
            {
                "status": "ok",
                "service": "DinnerBits API",
                "version": "1.0.0",
                "time": timezone.now().isoformat(),
            }
        )


class GameConfigView(PublicView):

    def get(self, request):
        return Response(get_config())


class FlavorsView(PublicView):

    def get(self, request):
        return Response({"flavors": FLAVORS})


class IngredientListView(PublicView):

    def get(self, request):
        queryset = Ingredient.objects.select_related("flavor_profile").all()
        category = request.query_params.get("category")
        if category:
            queryset = queryset.filter(category=category)
        max_level = request.query_params.get("level")
        if max_level:
            queryset = queryset.filter(unlock_level__lte=_safe_int(max_level, 8))
        return Response(IngredientSerializer(queryset, many=True).data)


class CustomerListView(PublicView):

    def get(self, request):
        queryset = Customer.objects.all()
        max_level = request.query_params.get("level")
        if max_level:
            queryset = queryset.filter(unlock_level__lte=_safe_int(max_level, 8))
        return Response(CustomerSerializer(queryset, many=True).data)


def read_username(request) -> str | None:
    serializer = UsernameSerializer(data=request.data)
    return serializer.validated_data["username"] if serializer.is_valid() else None


def refuse(code: str, detail: str, http_status: int) -> Response:
    """An error the game tells apart by its code. The text is for people reading the API."""
    return Response({"code": code, "detail": detail}, status=http_status)


INVALID_USERNAME = (
    "invalid_username",
    "A username has 3 to 20 characters: letters from a to z, digits, hyphens, or underscores.",
    status.HTTP_400_BAD_REQUEST,
)


class SignUpView(PlayerView):
    """Give the anonymous player of this browser a username. Everything they have stays."""

    throttle_classes = [AnonRateThrottle, ScopedRateThrottle]
    throttle_scope = "account"

    def post(self, request):
        username = read_username(request)
        if username is None:
            return refuse(*INVALID_USERNAME)
        player = request.player
        created = False
        if player.username is None:
            try:
                with transaction.atomic():
                    # Only one of two simultaneous requests may name the player.
                    created = bool(
                        Player.objects.filter(pk=player.pk, username=None).update(username=username)
                    )
            except IntegrityError:
                return refuse("username_taken", "That username is taken.", status.HTTP_409_CONFLICT)
            player.refresh_from_db(fields=["username"])
        # The answer to an earlier try may have been lost on the way, so the same name is fine.
        if player.username != username:
            return refuse(
                "already_signed_up", "This player already has a username.", status.HTTP_409_CONFLICT
            )
        return Response(
            {"token": str(player.token), "username": username},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class SignInView(PublicView):
    """Open the account behind a username. There is no password: the name is the key."""

    throttle_classes = [AnonRateThrottle, ScopedRateThrottle]
    throttle_scope = "account"

    def post(self, request):
        username = read_username(request)
        if username is None:
            return refuse(*INVALID_USERNAME)
        player = Player.objects.filter(username=username).first()
        if not player:
            return refuse("unknown_username", "Nobody has that username.", status.HTTP_404_NOT_FOUND)
        save = GameSave.objects.filter(player=player, slot="auto").first()
        return Response(
            {
                "token": str(player.token),
                "username": username,
                # Part of the answer, so that "no save yet" cannot be mistaken for a failed request.
                "save": SaveEnvelopeSerializer(save).data if save else None,
            }
        )


class SaveView(PlayerView):
    def get(self, request):
        slot = request.query_params.get("slot", "auto")
        if slot not in ("auto", "backup", "manual"):
            return Response(
                {"detail": "slot must be auto, backup, or manual"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        save = GameSave.objects.filter(player=request.player, slot=slot).first()
        if not save:
            return Response(
                {"detail": "No save exists for this slot."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(SaveEnvelopeSerializer(save).data)

    @transaction.atomic
    def post(self, request):
        serializer = SaveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        # A signed-in player may have several devices. One of them must not replace
        # what another one saved since, unless it says that it knows that save.
        stored = (
            GameSave.objects.select_for_update()
            .filter(player=request.player, slot=data["slot"])
            .first()
        )
        if (
            data["slot"] == "auto"
            and stored
            and stored.device not in ("", data["device"])
            and stored.checksum != data["base"]
        ):
            return refuse(
                "save_conflict",
                "Another device has saved this restaurant since.",
                status.HTTP_409_CONFLICT,
            )
        save, _ = GameSave.objects.update_or_create(
            player=request.player,
            slot=data["slot"],
            defaults={
                "version": data["version"],
                "payload": data["payload"],
                "checksum": data["checksum"],
                "byte_size": data["byte_size"],
                "device": data["device"],
            },
        )
        # A backup is not the restaurant the player is running.
        if data["slot"] != "backup":
            sync_save_snapshot(
                request.player,
                request.profile,
                request.restaurant,
                data["payload"],
            )
        return Response(
            {
                "slot": save.slot,
                "version": save.version,
                "saved_at": save.updated_at.isoformat(),
                "checksum": save.checksum,
                "byte_size": save.byte_size,
            },
            status=status.HTTP_201_CREATED,
        )


class OrderListCreateView(PlayerView):
    def get(self, request):
        queryset = (
            Order.objects.filter(player=request.player)
            .select_related("dish")
            .prefetch_related("ingredients")[:50]
        )
        return Response(OrderSerializer(queryset, many=True).data)

    @transaction.atomic
    def post(self, request):
        serializer = OrderInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        existing = (
            Order.objects.filter(
                player=request.player, client_order_id=data["client_order_id"]
            )
            .select_related("dish")
            .prefetch_related("ingredients")
            .first()
        )
        if existing:
            return Response(OrderSerializer(existing).data, status=status.HTTP_200_OK)

        customer = Customer.objects.filter(key=data["customer_key"]).first()
        if not customer:
            return Response(
                {"detail": "Unknown customer."}, status=status.HTTP_400_BAD_REQUEST
            )

        ingredient_keys = {item["ingredient_id"] for item in data["ingredients"]}
        db_ingredients = {
            ingredient.key: ingredient
            for ingredient in Ingredient.objects.filter(key__in=ingredient_keys).select_related(
                "flavor_profile"
            )
        }
        missing = ingredient_keys - set(db_ingredients)
        if missing:
            return Response(
                {"detail": f"Unknown ingredients: {', '.join(sorted(missing))}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            target = validate_target(data["target"])
            result = calculate_dish(
                data["ingredients"],
                {
                    key: {
                        "flavors": ingredient.flavor_profile.as_dict()
                        if hasattr(ingredient, "flavor_profile")
                        else {},
                        "cost": ingredient.cost,
                        "rarity": ingredient.rarity,
                        "sustainable": ingredient.sustainable,
                    }
                    for key, ingredient in db_ingredients.items()
                },
                target,
                customer,
                patience_remaining=data.get("patience_remaining", 0),
                patience_max=data.get("patience_max", 1),
            )
        except ValueError as error:
            return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)

        order = Order.objects.create(
            player=request.player,
            client_order_id=data["client_order_id"],
            customer=customer,
            customer_name=customer.name,
            day=data["day"],
            target=target,
            server_score=result["score"],
            grade=result["grade"],
            coins_awarded=result["coins"],
            reputation_awarded=result["reputation"],
            patience_remaining=data.get("patience_remaining", 0),
            patience_max=data.get("patience_max", 1),
        )
        for item in data["ingredients"]:
            ingredient = db_ingredients[item["ingredient_id"]]
            OrderIngredient.objects.create(
                order=order,
                ingredient_key=ingredient.key,
                name=ingredient.name,
                quantity=item["quantity"],
                freshness=item["freshness"],
            )
        DishResult.objects.create(
            order=order,
            flavors=result["flavors"],
            quality=result["quality"],
            synergies=result["synergies"],
            conflicts=result["conflicts"],
            feedback=result["feedback"],
            sustainable_count=result["sustainable_count"],
        )

        profile = PlayerProfile.objects.select_for_update().get(
            player=request.player
        )
        profile.total_served = F("total_served") + 1
        profile.total_earned = F("total_earned") + result["coins"]
        profile.reputation = max(0, profile.reputation + result["reputation"])
        profile.level = level_for_reputation(profile.reputation)
        profile.stars = stars_for_reputation(profile.reputation)
        profile.save()
        profile.refresh_from_db()

        order = (
            Order.objects.select_related("dish")
            .prefetch_related("ingredients")
            .get(pk=order.pk)
        )
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class OrderHistoryView(PlayerView):
    def get(self, request):
        queryset = (
            Order.objects.filter(player=request.player)
            .select_related("dish")
            .prefetch_related("ingredients")[:100]
        )
        return Response(OrderSerializer(queryset, many=True).data)


class ProgressionView(PlayerView):
    def get(self, request):
        profile = request.profile
        next_level = next(
            (entry for entry in LEVELS if entry["level"] == profile.level + 1), None
        )
        new_achievements = PlayerAchievement.objects.filter(
            player=request.player
        ).count()
        return Response(
            {
                "profile": PlayerProfileSerializer(profile).data,
                "next_level": next_level,
                "achievements_unlocked": new_achievements,
                "restaurant": {
                    "name": request.restaurant.name,
                    "day": request.restaurant.day,
                    "level": request.restaurant.level,
                    "stars": request.restaurant.stars,
                    "upgrades": request.restaurant.upgrades,
                    "employees": request.restaurant.employees,
                },
            }
        )


class UpgradeListView(PlayerView):
    def get(self, request):
        upgrades = list(Upgrade.objects.all())
        purchased = {
            upgrade.upgrade_id: upgrade
            for upgrade in PlayerUpgrade.objects.filter(player=request.player)
        }
        data = UpgradeSerializer(upgrades, many=True).data
        for entry, upgrade in zip(data, upgrades):
            owned = purchased.get(upgrade.key)
            level = owned.level if owned else 0
            entry["purchased_level"] = level
            entry["next_cost"] = (
                None if level >= upgrade.max_level else upgrade.cost_for_level(level)
            )
            entry["locked"] = request.profile.level < upgrade.prerequisite_level
        return Response({"coins": request.profile.coins, "upgrades": data})


class UpgradePurchaseView(PlayerView):
    @transaction.atomic
    def post(self, request):
        serializer = PurchaseInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        upgrade = Upgrade.objects.filter(key=serializer.validated_data["upgrade_key"]).first()
        if not upgrade:
            return Response(
                {"detail": "Unknown upgrade."}, status=status.HTTP_404_NOT_FOUND
            )

        profile = PlayerProfile.objects.select_for_update().get(player=request.player)
        if profile.level < upgrade.prerequisite_level:
            return Response(
                {
                    "detail": f"Requires restaurant level {upgrade.prerequisite_level}."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        owned = (
            PlayerUpgrade.objects.select_for_update()
            .filter(player=request.player, upgrade=upgrade)
            .first()
        )
        current_level = owned.level if owned else 0
        if current_level >= upgrade.max_level:
            return Response(
                {"detail": "That upgrade is already at maximum level."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        cost = upgrade.cost_for_level(current_level)
        if profile.coins < cost:
            return Response(
                {"detail": f"Not enough coins. The upgrade costs {cost}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        profile.coins -= cost
        profile.save(update_fields=["coins", "updated_at"])
        if owned:
            owned.level += 1
            owned.save(update_fields=["level"])
        else:
            owned = PlayerUpgrade.objects.create(
                player=request.player, upgrade=upgrade, level=1
            )
        return Response(
            {
                "upgrade": UpgradeSerializer(upgrade).data,
                "purchased_level": owned.level,
                "next_cost": (
                    None
                    if owned.level >= upgrade.max_level
                    else upgrade.cost_for_level(owned.level)
                ),
                "coins": profile.coins,
            }
        )


class EmployeeListView(PublicView):
    def get(self, request):
        employees = Employee.objects.all()
        return Response(EmployeeSerializer(employees, many=True).data)


class AchievementListView(PlayerView):
    def get(self, request):
        unlocked = set(
            PlayerAchievement.objects.filter(player=request.player).values_list(
                "achievement_id", flat=True
            )
        )
        achievements = AchievementSerializer(
            Achievement.objects.all(), many=True, context={"unlocked": unlocked}
        ).data
        return Response(
            {"unlocked": len(unlocked), "total": len(achievements), "achievements": achievements}
        )


class StatisticsView(PlayerView):
    def get(self, request):
        aggregate = Order.objects.filter(player=request.player).aggregate(
            orders=Count("id"),
            average_score=Avg("server_score"),
            best_score=Max("server_score"),
            perfects=Count("id", filter=Q(grade="perfect")),
            total_coins=Sum("coins_awarded"),
        )
        aggregate["average_score"] = (
            round(aggregate["average_score"], 1)
            if aggregate["average_score"] is not None
            else 0
        )
        aggregate["total_coins"] = aggregate["total_coins"] or 0
        return Response(
            {
                "profile": PlayerProfileSerializer(request.profile).data,
                "orders": aggregate,
                "reports": DailyReport.objects.filter(player=request.player).count(),
                "achievements": PlayerAchievement.objects.filter(
                    player=request.player
                ).count(),
            }
        )


class LeaderboardView(PublicView):
    """Ranks players by orders the server scored itself.

    Level and stars follow from the reputation of those orders. The profile is no
    source for them, because uploaded saves write to it.
    """

    def get(self, request):
        rows = (
            Order.objects.values("player_id")
            .annotate(
                order_count=Count("id"),
                average_score=Avg("server_score"),
                total_coins=Sum("coins_awarded"),
                total_reputation=Sum("reputation_awarded"),
                perfects=Count("id", filter=Q(grade="perfect")),
            )
            .order_by("-average_score", "-order_count")[:25]
        )
        profiles = {
            profile.player_id: profile
            for profile in PlayerProfile.objects.filter(
                player_id__in=[row["player_id"] for row in rows]
            ).select_related("player")
        }
        leaderboard = []
        for index, row in enumerate(rows, start=1):
            profile = profiles.get(row["player_id"])
            if not profile:
                continue
            reputation = max(0, row["total_reputation"] or 0)
            leaderboard.append(
                {
                    "rank": index,
                    "display_name": profile.player.display_name,
                    "level": level_for_reputation(reputation),
                    "stars": stars_for_reputation(reputation),
                    "orders": row["order_count"],
                    "average_score": round(row["average_score"] or 0, 1),
                    "perfects": row["perfects"],
                    "total_coins": row["total_coins"] or 0,
                }
            )
        return Response({"leaderboard": leaderboard, "updated_at": timezone.now().isoformat()})


class ProfileView(PlayerView):
    def get(self, request):
        return Response(
            {
                "player": PlayerSerializer(request.player).data,
                "profile": PlayerProfileSerializer(request.profile).data,
            }
        )

    def patch(self, request):
        display_name = request.data.get("display_name")
        if display_name is not None:
            name = str(display_name).strip()[:64]
            if not name:
                return Response(
                    {"detail": "display_name cannot be empty."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            request.player.display_name = name
            request.player.save(update_fields=["display_name"])
            request.restaurant.chef_name = name
            request.restaurant.save(update_fields=["chef_name", "updated_at"])
        return self.get(request)


class ReportListCreateView(PlayerView):
    def get(self, request):
        reports = DailyReport.objects.filter(player=request.player)[:100]
        return Response(
            {
                "reports": [
                    {
                        "day": report.day,
                        "revenue": report.revenue,
                        "expenses": report.expenses,
                        "profit": report.profit,
                        "served": report.served,
                        "payload": report.payload,
                        "created_at": report.created_at.isoformat(),
                    }
                    for report in reports
                ]
            }
        )

    @transaction.atomic
    def post(self, request):
        serializer = DailyReportInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        report, created = DailyReport.objects.update_or_create(
            player=request.player,
            day=data["day"],
            defaults={
                "revenue": data["revenue"],
                "expenses": data["expenses"],
                "profit": data["profit"],
                "served": data["served"],
                "payload": data.get("payload", {}),
            },
        )
        return Response(
            {
                "day": report.day,
                "created": created,
                "profit": report.profit,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )