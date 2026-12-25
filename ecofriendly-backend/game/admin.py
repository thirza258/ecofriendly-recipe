from django.contrib import admin

from .models import (
    Achievement,
    Customer,
    DailyReport,
    DishResult,
    Employee,
    FlavorProfile,
    GameSave,
    Ingredient,
    IngredientStock,
    Order,
    OrderIngredient,
    Player,
    PlayerAchievement,
    PlayerProfile,
    PlayerUpgrade,
    Restaurant,
    Upgrade,
)


@admin.register(Ingredient)
class IngredientAdmin(admin.ModelAdmin):
    list_display = ("key", "name", "category", "cost", "rarity", "unlock_level")
    list_filter = ("category", "rarity", "unlock_level")
    search_fields = ("key", "name")


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ("key", "name", "title", "difficulty", "patience", "unlock_level")
    list_filter = ("difficulty", "special", "unlock_level")


@admin.register(Player)
class PlayerAdmin(admin.ModelAdmin):
    list_display = ("token", "username", "display_name", "created_at", "last_seen")
    search_fields = ("username", "display_name")


class OrderIngredientInline(admin.TabularInline):
    model = OrderIngredient
    extra = 0


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("client_order_id", "player", "customer_name", "server_score", "grade", "created_at")
    list_filter = ("grade", "day")
    search_fields = ("client_order_id", "customer_name", "player__display_name")
    inlines = [OrderIngredientInline]


admin.site.register(PlayerProfile)
admin.site.register(Restaurant)
admin.site.register(GameSave)
admin.site.register(FlavorProfile)
admin.site.register(Upgrade)
admin.site.register(Employee)
admin.site.register(Achievement)
admin.site.register(PlayerAchievement)
admin.site.register(PlayerUpgrade)
admin.site.register(IngredientStock)
admin.site.register(DailyReport)
admin.site.register(DishResult)
