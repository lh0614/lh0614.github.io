"""Local configuration; never log values or search outside backend/.env."""

import os
from pathlib import Path

from dotenv import dotenv_values

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


def setting(name: str, default: str = "") -> str:
    if name in os.environ:
        return os.environ[name]
    return dotenv_values(ENV_FILE).get(name) or default
