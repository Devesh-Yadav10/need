from __future__ import annotations

import sys

import pytest

from needkit import TransportError
from needkit.transports import exec_transport


def test_exec_stops_after_output_limit(tmp_path):
    finished = tmp_path / "finished"
    command = [
        sys.executable,
        "-c",
        "import os, pathlib, sys, time; os.write(sys.stdout.fileno(), b'x' * 16384); time.sleep(2); pathlib.Path(sys.argv[1]).touch()",
        str(finished),
    ]
    with pytest.raises(TransportError) as error:
        exec_transport(command=command, timeout=5, max_bytes=1024)
    assert (error.value.kind, str(error.value)) == ("too_large", "the output is larger than 1024 bytes")
    assert not finished.exists()


def test_exec_timeout_without_output():
    command = [sys.executable, "-c", "import time; time.sleep(1)"]
    with pytest.raises(TransportError) as error:
        exec_transport(command=command, timeout=0.05, max_bytes=1024)
    assert error.value.kind == "timeout"
    assert str(error.value) == f'"{sys.executable}" did not finish within 50 ms'


def test_exec_preserves_stdin_and_small_output():
    command = [sys.executable, "-c", "import sys; sys.stdout.buffer.write(sys.stdin.buffer.read())"]
    assert exec_transport(command=command, timeout=1, max_bytes=1024, stdin="hello") == {
        "status": 0,
        "headers": {},
        "text": "hello",
    }
