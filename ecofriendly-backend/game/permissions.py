"""Token-based player identity.

The browser stores a random UUID and sends it as X-Player-Token. There is no
password or email: the token is the account. A player can choose a username, and
signing in with it returns the token. Player endpoints reject missing or
malformed tokens and scope every query to the requesting player.
"""

from __future__ import annotations

import uuid

from django.utils import timezone
from rest_framework.exceptions import NotAuthenticated
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from .models import Player, PlayerProfile, Restaurant


class PlayerView(APIView):
    permission_classes = [AllowAny]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        raw_token = request.headers.get("X-Player-Token") or request.META.get(
            "HTTP_X_PLAYER_TOKEN"
        )
        if not raw_token:
            raise NotAuthenticated(
                "Missing X-Player-Token header. The game creates one automatically."
            )
        try:
            token = uuid.UUID(str(raw_token))
        except (ValueError, TypeError, AttributeError) as exc:
            raise NotAuthenticated("X-Player-Token must be a valid UUID.") from exc

        player, _ = Player.objects.get_or_create(token=token)
        profile, _ = PlayerProfile.objects.get_or_create(player=player)
        restaurant, _ = Restaurant.objects.get_or_create(player=player)

        Player.objects.filter(pk=player.pk).update(last_seen=timezone.now())
        player.last_seen = timezone.now()

        request.player = player
        request.profile = profile
        request.restaurant = restaurant

    def get_authenticate_header(self, request):
        return "PlayerToken"

    def get_player(self):
        return self.request.player


def get_or_create_profile(player: Player) -> PlayerProfile:
    profile, _ = PlayerProfile.objects.get_or_create(player=player)
    return profile
