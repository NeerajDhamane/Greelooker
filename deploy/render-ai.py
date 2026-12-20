"""Run private inference and, when explicitly enabled, consent-gated local training."""
import os
import signal
import subprocess
import sys
import time

# Render mounts the persistent disk during deployment. Initialize ownership
# before dropping privileges, including for the model writer.
if os.getuid() == 0:
    os.chown('/models', 10001, 10001)
    os.setgroups([])
    os.setgid(10001)
    os.setuid(10001)

stopping = False
children = []

def stop(_signum, _frame):
    global stopping
    stopping = True
    for process in children:
        if process.poll() is None:
            os.killpg(process.pid, signal.SIGTERM)

signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)

inference = subprocess.Popen(
    [sys.executable, '-m', 'uvicorn', 'app.main:create_app', '--factory',
     '--host', '0.0.0.0', '--port', '8000', '--limit-concurrency', '32',
     '--timeout-keep-alive', '5'], cwd='/app/ai', start_new_session=True)
children.append(inference)
if os.environ.get('AI_LEARNING_WORKER_ENABLED') == 'true':
    trainer = subprocess.Popen(
        ['node', '/app/backend/scripts/run-feedback-cycle.js', '--watch', '--promote', '--ephemeral'],
        cwd='/app', start_new_session=True)
    children.append(trainer)

try:
    while not stopping and all(child.poll() is None for child in children):
        time.sleep(1)
finally:
    failed = not stopping
    stop(signal.SIGTERM, None)
    deadline = time.monotonic() + 20
    for child in children:
        try:
            child.wait(timeout=max(0.1, deadline-time.monotonic()))
        except subprocess.TimeoutExpired:
            os.killpg(child.pid, signal.SIGKILL)
            child.wait()
    sys.exit(1 if failed else 0)
