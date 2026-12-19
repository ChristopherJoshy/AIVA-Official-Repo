import json
import os
import subprocess
import sys
import threading
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4


def exercise(command, data, restore):
    with subprocess.Popen(command, env=dict(os.environ, AIVA_DATA_DIR=data), stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE) as child:
        timer = threading.Timer(25, child.kill)
        timer.start()
        try:
            def call(op, revision=0, **fields):
                token = uuid4().hex
                msg = dict(op=op, data=fields, request=token, version=1, revision=revision)
                child.stdin.write(json.dumps(msg).encode() + b'\n')
                child.stdin.flush()
                response = json.loads(child.stdout.readline())
                assert response['request'] == token and 'error' not in response, response
                return response['result']

            if restore:
                state = call('recover')
                assert state['revision'] == 3 and state['tasks'][0]['start']
                assert state['tasks'][0]['title'] == 'Résumé Ω'
                return
            assert call('snapshot')['tasks'] == []
            draft = call('parse', text='Résumé Ω tomorrow by 5 pm, 30 min, high priority')['draft']
            key = call('save', task=draft)['selected']
            proposal = call('propose', 1, keys=[key])
            assert not call('snapshot')['tasks'][0]['start']
            assert call('apply', 1, proposal=proposal['id'], allowLate=True)['tasks'][0]['start']
            assert call('complete', 2, id=key)['tasks'][0]['done']
        finally:
            child.stdin.close()
            child.wait(timeout=6)
            timer.cancel()
        assert child.returncode == 0


if __name__ == '__main__':
    cmd = [sys.executable, '-m', 'aiva_control.planner.worker'] if '--source' in sys.argv else [str(Path('dist/AIVA/AivaPlanner/AivaPlanner.exe').resolve())]
    with TemporaryDirectory() as folder:
        exercise(cmd, folder, False)
        exercise(cmd, folder, True)
        print('Planner smoke passed: draft, save, solve, review, apply, complete, restart and shutdown.')
