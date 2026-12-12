import sqlite3
import threading
import time

import pytest
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from shared.db import Database


def test_connection_pragmas(db: Database):
    with db.read() as s:
        assert s.execute(text("PRAGMA journal_mode")).scalar() == "wal"
        assert s.execute(text("PRAGMA foreign_keys")).scalar() == 1
        assert s.execute(text("PRAGMA busy_timeout")).scalar() == 200
        assert s.execute(text("PRAGMA synchronous")).scalar() == 1  # NORMAL


def test_write_session_commits_and_rolls_back(db: Database):
    with db.write() as s:
        s.execute(text("CREATE TABLE t (x INTEGER)"))
        s.execute(text("INSERT INTO t VALUES (1)"))
    with pytest.raises(RuntimeError), db.write() as s:
        s.execute(text("INSERT INTO t VALUES (2)"))
        raise RuntimeError("boom")
    with db.read() as s:
        assert s.execute(text("SELECT x FROM t")).scalars().all() == [1]


def test_write_takes_lock_immediately(db: Database):
    """BEGIN IMMEDIATE: while one write transaction is open, a second writer cannot
    even begin; it waits busy_timeout (200 ms here), then fails with 'locked'.
    A plain sqlite3 connection checks this so it cannot share our pool."""
    in_tx = threading.Event()
    release = threading.Event()

    def holder():
        with db.write() as s:
            s.execute(text("SELECT 1"))  # forces BEGIN IMMEDIATE to run
            in_tx.set()
            release.wait(5)

    t = threading.Thread(target=holder)
    t.start()
    assert in_tx.wait(5)
    try:
        other = sqlite3.connect(db.path, isolation_level=None, timeout=0.2)
        started = time.monotonic()
        with pytest.raises(sqlite3.OperationalError, match="locked"):
            other.execute("BEGIN IMMEDIATE")
        assert time.monotonic() - started >= 0.15
        other.close()

        # Readers are not blocked by the writer (WAL).
        with db.read() as s:
            assert s.execute(text("SELECT 1")).scalar() == 1
    finally:
        release.set()
        t.join()


def test_second_immediate_writer_through_database_times_out(db: Database):
    in_tx = threading.Event()
    release = threading.Event()

    def holder():
        with db.write() as s:
            s.execute(text("SELECT 1"))
            in_tx.set()
            release.wait(5)

    t = threading.Thread(target=holder)
    t.start()
    assert in_tx.wait(5)
    try:
        with pytest.raises(OperationalError, match="locked"), db.write() as s:
            s.execute(text("SELECT 1"))
    finally:
        release.set()
        t.join()


def test_foreign_keys_enforced(db: Database):
    with db.write() as s:
        s.execute(text("CREATE TABLE parent (id INTEGER PRIMARY KEY)"))
        s.execute(text("CREATE TABLE child (pid INTEGER REFERENCES parent(id))"))
    with pytest.raises(Exception, match="FOREIGN KEY"), db.write() as s:
        s.execute(text("INSERT INTO child VALUES (42)"))
