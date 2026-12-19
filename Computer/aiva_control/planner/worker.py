import json
import sys
import threading
import time
from dataclasses import replace

from aiva_control.config import Settings, instance_dir
from aiva_control.planner.models import Problem, require, view
from aiva_control.planner.parser import parse
from aiva_control.planner.scheduler import propose
from aiva_control.planner.store import Store, private_path

_MAX_REQUEST_BYTES = 64 * 1024


def main():
    output = sys.stdout.buffer
    sys.stdout = sys.stderr
    output_lock = threading.Lock()
    proposal_lock = threading.Lock()
    store = None
    proposals = {}

    def reply(token, **body):
        encoded_reply = json.dumps({'request': token, **body}, ensure_ascii=False).encode('utf8')
        with output_lock:
            output.write(encoded_reply + b'\n')
            output.flush()

    def compute(token, state, data):
        try:
            result = propose(state, data['keys'], data.get('strict') is True, time.time())
            proposals.clear()
            proposals[result['id']] = result
            reply(token, result=result)
        except Problem as exc:
            reply(token, error=str(exc))
        except Exception:
            reply(token, error='The scheduler is unavailable. Schedule manually or retry.')
        finally:
            proposal_lock.release()

    for line in iter(lambda: sys.stdin.buffer.readline(_MAX_REQUEST_BYTES + 1), b''):
        token = None
        if len(line) > _MAX_REQUEST_BYTES:
            break
        try:
            request = json.loads(line)
            token = request['request']
            require(request['version'] == 1 and isinstance(token, str) and 0 < len(token) <= 80,
                    'Incompatible planner. Reinstall the complete app.')
            op, data = request['op'], request.get('data', {})
            if store is None:
                settings = Settings.from_env()
                path = private_path(replace(settings, data_dir=instance_dir(settings.data_dir)))
                if op == 'recover' and not path.exists():
                    reply(token, result={})
                    return
                store = Store(path)
            if op in ('snapshot', 'recover'):
                result = view(store.read())
            elif op == 'parse':
                result = parse(data['text'], store.read(), time.time())
            elif op == 'propose':
                state = store.read()
                require(request['revision'] == state['revision'], 'Refresh your plan before scheduling.')
                from scipy.optimize import milp
                require(callable(milp), 'The scheduler is not installed.')
                require(proposal_lock.acquire(False), 'A proposal is already being calculated.')
                threading.Thread(target=compute, args=(token, state, data), daemon=True).start()
                continue
            else:
                result = store.change(request, time.time(), proposals.get(data.get('proposal')))
            reply(token, result=result)
        except Problem as exc:
            reply(token, error=str(exc))
        except Exception:
            reply(token, error='Cannot access My Workflow. Check the planner installation, disk space and folder permissions.')
    if store:
        store.db.close()


if __name__ == '__main__':
    main()
