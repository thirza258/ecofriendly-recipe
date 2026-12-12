"""Seed the catalog tables from the shared game data fixture."""

from django.core.management.base import BaseCommand
from django.db import transaction

from game.catalogs import load_catalogs
from game.models import (
    Achievement,
    Customer,
    CustomerPreference,
    Employee,
    FlavorProfile,
    Ingredient,
    Upgrade,
)


class Command(BaseCommand):
    help = "Load or refresh DinnerBits ingredients, customers, upgrades, employees, and achievements."

    @transaction.atomic
    def handle(self, *args, **options):
        data = load_catalogs()

        for item in data.get("ingredients", []):
            ingredient, _ = Ingredient.objects.update_or_create(
                key=item["id"],
                defaults={
                    "name": item["name"],
                    "category": item["category"],
                    "shape": item.get("shape", ""),
                    "colors": item.get("colors", []),
                    "cost": item.get("cost", 1),
                    "rarity": item.get("rarity", 1),
                    "unlock_level": item.get("unlockLevel", 1),
                    "description": item.get("description", ""),
                    "note": item.get("note", ""),
                    "sustainable": item.get("sustainable", False),
                },
            )
            flavors = item.get("flavors", {})
            FlavorProfile.objects.update_or_create(
                ingredient=ingredient,
                defaults={
                    "salty": flavors.get("salty", 0),
                    "sweet": flavors.get("sweet", 0),
                    "sour": flavors.get("sour", 0),
                    "spicy": flavors.get("spicy", 0),
                    "bitter": flavors.get("bitter", 0),
                    "umami": flavors.get("umami", 0),
                },
            )

        for item in data.get("customers", []):
            customer, _ = Customer.objects.update_or_create(
                key=item["id"],
                defaults={
                    "name": item["name"],
                    "title": item["title"],
                    "description": item.get("description", ""),
                    "sprite": item.get("sprite", ""),
                    "patience": item.get("patience", 90),
                    "difficulty": item.get("difficulty", "beginner"),
                    "favorites": item.get("favorites", []),
                    "disliked": item.get("disliked", []),
                    "tolerance": item.get("tolerance", 0),
                    "tip_multiplier": item.get("tipMultiplier", 1.0),
                    "unlock_level": item.get("unlockLevel", 1),
                    "special": item.get("special", False),
                    "accent": item.get("accent", ""),
                    "quote": item.get("quote", ""),
                },
            )
            customer.preferences.all().delete()
            preferences = [
                CustomerPreference(customer=customer, flavor=flavor, favorite=True)
                for flavor in item.get("favorites", [])
            ] + [
                CustomerPreference(customer=customer, flavor=flavor, favorite=False)
                for flavor in item.get("disliked", [])
            ]
            CustomerPreference.objects.bulk_create(preferences, ignore_conflicts=True)

        for item in data.get("upgrades", []):
            Upgrade.objects.update_or_create(
                key=item["id"],
                defaults={
                    "name": item["name"],
                    "description": item.get("description", ""),
                    "effect_text": item.get("effectText", ""),
                    "base_cost": item.get("baseCost", 100),
                    "cost_growth": item.get("costGrowth", 1.6),
                    "max_level": item.get("maxLevel", 1),
                    "prerequisite_level": item.get("prerequisiteLevel", 1),
                    "icon": item.get("icon", ""),
                },
            )

        for item in data.get("employees", []):
            Employee.objects.update_or_create(
                key=item["id"],
                defaults={
                    "name": item["name"],
                    "role": item.get("role", ""),
                    "description": item.get("description", ""),
                    "ability": item.get("ability", ""),
                    "hire_cost": item.get("hireCost", 100),
                    "base_salary": item.get("baseSalary", 10),
                    "max_level": item.get("maxLevel", 3),
                    "prerequisite_level": item.get("prerequisiteLevel", 1),
                    "accent": item.get("accent", ""),
                },
            )

        for item in data.get("achievements", []):
            Achievement.objects.update_or_create(
                key=item["id"],
                defaults={
                    "name": item["name"],
                    "description": item.get("description", ""),
                    "icon": item.get("icon", ""),
                },
            )

        self.stdout.write(
            self.style.SUCCESS(
                "Seeded "
                f"{Ingredient.objects.count()} ingredients, "
                f"{Customer.objects.count()} customers, "
                f"{Upgrade.objects.count()} upgrades, "
                f"{Employee.objects.count()} employees, "
                f"{Achievement.objects.count()} achievements."
            )
        )
