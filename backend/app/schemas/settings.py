from pydantic import BaseModel


class SettingsRead(BaseModel):
    welcome_dismissed: bool


class SettingsUpdate(BaseModel):
    welcome_dismissed: bool | None = None
