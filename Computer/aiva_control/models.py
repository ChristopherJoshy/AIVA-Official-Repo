from __future__ import annotations

import unicodedata
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


Permission = Literal["system.read", "files.read", "screen.view", "screen.control"]


class PairRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=8, max_length=8, pattern=r"^[0-9]{8}$")
    controller_name: str = Field(min_length=1, max_length=64)
    permissions: list[Permission] = Field(default_factory=lambda: ["system.read", "files.read"])

    @model_validator(mode="after")
    def validate_permissions(self) -> "PairRequest":
        if any(unicodedata.category(char) in {"Cc", "Cf", "Zl", "Zp"} for char in self.controller_name):
            raise ValueError("Use a single-line controller name without control characters")
        if len(self.permissions) != len(set(self.permissions)):
            raise ValueError("Permissions must not contain duplicates")
        if "screen.control" in self.permissions and "screen.view" not in self.permissions:
            raise ValueError("Screen control also requires screen viewing permission")
        return self


class DesktopSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enable_control: bool = False


class DesktopInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["move", "click", "scroll", "key", "type"]
    x: float | None = Field(default=None, ge=0, le=1)
    y: float | None = Field(default=None, ge=0, le=1)
    button: Literal["left", "right"] = "left"
    scroll_amount: int | None = Field(default=None, ge=-3, le=3)
    key: str | None = Field(default=None, min_length=1, max_length=20)
    text: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_action_fields(self) -> "DesktopInput":
        if self.action in {"move", "click", "scroll"} and (self.x is None or self.y is None):
            raise ValueError("Pointer actions require normalized x and y coordinates")
        if self.action == "scroll" and (self.scroll_amount is None or self.scroll_amount == 0):
            raise ValueError("Scroll actions require a non-zero scroll_amount")
        if self.action == "key" and not self.key:
            raise ValueError("Key actions require a key")
        if self.action == "type" and self.text is None:
            raise ValueError("Type actions require text")
        return self
