"""Unit tests for graph-service snapshot I/O error transparency and engine_mode reporting."""
from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

SERVICE_ROOT = Path(__file__).resolve().parents[1]
if str(SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(SERVICE_ROOT))

from engine.ladybug_store import LadybugGraphStore  # noqa: E402
from engine.snapshot_io import save_snapshot, sync_node_to_ladybug  # noqa: E402


class TestGraphSnapshotAndEngineMode(unittest.TestCase):
    def test_stats_reports_fallback_reason_honestly(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = LadybugGraphStore(os.path.join(tmp, "g.lbdb"), os.path.join(tmp, "snap.json"))
            stats = store.stats()
            self.assertIn(stats["engine_mode"], ("ladybugdb-embedded", "persisted-property-graph"))
            if stats["engine_mode"] == "persisted-property-graph":
                self.assertEqual(stats["engine_fallback_reason"], "package_not_installed")

    def test_save_snapshot_raises_instead_of_swallowing_os_error(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bad_path = Path(tmp) / "snap.json"
            with mock.patch("pathlib.Path.write_text", side_effect=OSError("disk full")):
                with self.assertRaises(OSError):
                    save_snapshot(bad_path, "persisted-property-graph", {}, {}, set(), set())

    def test_sync_node_to_ladybug_raises_on_engine_error(self) -> None:
        failing_conn = mock.Mock()
        failing_conn.execute.side_effect = RuntimeError("ladybug write error")
        node = {
            "id": "PRODUCT-p1", "label": "Product", "source_id": "p1",
            "source_system": "CORE", "name": "Sac", "metadata": {},
            "last_synced_at": "2026-12-21T00:00:00Z", "source_version": 1,
        }
        with self.assertRaises(RuntimeError):
            sync_node_to_ladybug(failing_conn, node)


if __name__ == "__main__":
    unittest.main()
