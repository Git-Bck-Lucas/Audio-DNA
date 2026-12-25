"""Zwei Migrationen mit demselben Vorgaenger brechen den Deploy ab. Das soll vorher auffallen."""
from pathlib import Path

from alembic.script import ScriptDirectory

import backend


def test_migrations_form_a_single_chain():
    scripts = ScriptDirectory(str(Path(backend.__file__).parent / "migrations"))
    assert len(scripts.get_heads()) == 1
