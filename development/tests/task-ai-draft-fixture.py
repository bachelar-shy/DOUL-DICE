"""Offline-only contract check for the retained DOUL Task v3 draft engine.

The future provider must be separately configured, quota-controlled and authorized.
This tool supplies synthetic provider responses only. It cannot call the live API.
"""
import datetime as dt
import json
import pathlib
import sys
source=pathlib.Path(sys.argv[1]).resolve(strict=True)
sys.path.insert(0,str(source))
import ai_engine_v3 as engine
import ai_tasks as helper
def run(data):
    now=dt.datetime.fromisoformat(data["now"])
    if now.utcoffset()!=dt.timedelta(hours=7):
        raise ValueError("Vietnam local time required")
    response=data["synthetic_response"]
    def transport(payload,_):
        assert payload["store"] is False
        return response
    result=engine.analyze(data["text"],data["categories"],data.get("own",[]),now,"17:30",
                          key="sk-offline-fixture-only-000000",response_transport=transport,
                          context={"source":"manual"},output_language=data["language"])
    return result
try:
    raw=sys.stdin.buffer.read(65537)
    if len(raw)>65536:raise ValueError("input too large")
    print(json.dumps(run(json.loads(raw)),ensure_ascii=False))
except (ValueError,KeyError,TypeError,helper.AIError):
    print(json.dumps({"error":"Draft analysis rejected"}))
    sys.exit(2)
