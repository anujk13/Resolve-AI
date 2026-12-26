import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Ensure backend directory is importable
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Use isolated test SQLite DB and Chroma folder
TEST_DB = BACKEND_DIR / "test_resolveai.db"
TEST_CHROMA = BACKEND_DIR / "test_chroma_data"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["CHROMA_PERSIST_DIR"] = str(TEST_CHROMA)
os.environ["GEMINI_API_KEY"] = ""
os.environ["SEED_DEMO_DATA"] = "true"

from app.core.config import get_settings  # noqa: E402

get_settings.cache_clear()

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    if TEST_DB.exists():
        TEST_DB.unlink()
    with TestClient(app) as c:
        yield c
    if TEST_DB.exists():
        try:
            TEST_DB.unlink()
        except OSError:
            pass
