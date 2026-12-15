from __future__ import annotations

import hashlib
import json
import sys
from collections import Counter
from pathlib import Path


def rows(path: Path):
    with path.open(encoding="utf-8") as file:
        for line in file:
            yield json.loads(line)


def digest(path: Path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def audit(trace: Path):
    verified = Counter()
    cash = Counter()
    gold = gold_in = gold_out = 0
    observed = decided = 0
    settlements = set()
    fish_ids = set()
    xp_baseline = confirmed_xp = 0
    entries = set()
    pending = []
    matching_offline = []
    delta_cash = 0
    max_slice = 0
    red_slices = []
    offline = Counter()
    latest = None
    for row in rows(trace):
        kind = row.get("kind")
        if kind == "candidate":
            observed += 1
            assert row["event"] == observed
            before, after = row["before"], row["after"]
            total = int(before["gold"])
            incoming = outgoing = 0
            for entry in row["entries"]:
                change = int(entry["delta"])
                total += change
                incoming += max(0, change)
                outgoing += max(0, -change)
                assert total >= 0 and total == int(entry["balanceAfter"])
            assert total == int(after["gold"])
            assert incoming == int(after["goldIn"]) - int(before["goldIn"])
            assert outgoing == int(after["goldOut"]) - int(before["goldOut"])
            assert int(after["points"]) == int(after["unspent"]) + sum(map(int, after["allocated"].values()))
            pending.append(row)
            verified["candidate_rows"] += 1
        elif kind == "confirmed":
            if row["through"] == 0 and row.get("expected") is None:
                observed = decided = 0
                pending.clear()
                settlements.clear()
                fish_ids.clear()
                entries.clear()
                latest = row["assets"]
                verified["domains"] += 1
                gold, gold_in, gold_out = map(int, (latest["gold"], latest["goldIn"], latest["goldOut"]))
                xp_baseline = int(latest["xp"])
                confirmed_xp = 0
            assert row["through"] == observed
            assert row["afterEvent"] == decided
            for candidate in pending:
                fish_terminal = candidate.get("settlement")
                if fish_terminal is not None:
                    assert fish_terminal["attemptId"] not in settlements
                    settlements.add(fish_terminal["attemptId"])
                    verified["confirmed_settlements"] += 1
                    confirmed_xp += int(fish_terminal["xp"])
                    if fish_terminal.get("fishId"):
                        assert fish_terminal["fishId"] not in fish_ids
                        fish_ids.add(fish_terminal["fishId"])
                        verified["confirmed_unique_fish"] += 1
                for entry in candidate["entries"]:
                    assert entry["id"] not in entries
                    entries.add(entry["id"])
                    if entry["reason"] == "AUTO_SALE":
                        assert entry["autoSale"]["fishId"]
                    cash[entry["reason"]] += int(entry["delta"])
                    verified["confirmed_cash_entries"] += 1
            latest = row["assets"]
            assert int(latest["gold"]) == gold + int(latest["goldIn"]) - gold_in - (int(latest["goldOut"]) - gold_out)
            delta_cash = int(latest["gold"]) - gold
            assert int(latest["xp"]) == xp_baseline + confirmed_xp
            decided = observed
            pending.clear()
            verified["commits"] += 1
        elif kind == "unconfirmed":
            assert row["afterEvent"] == decided
            assert row["through"] == observed
            verified["discarded_rows"] += len(pending)
            verified["unconfirmed_commits"] += 1
            pending.clear()
            decided = observed
        elif kind == "advance" and row["mode"] == "OFFLINE":
            max_slice = max(row["settlements"], max_slice)
            if row.get("retainedNewTerminals", row["settlements"]) < row["settlements"]:
                red_slices.append({key: row[key] for key in ("from", "to", "settlements", "retainedNewTerminals")})
        elif kind == "offline-confirmed":
            report = row["report"]
            duration = report["endedAt"] - report["startedAt"]
            acc = report["acc"]
            assert acc["fishingMs"] + acc["pausedMs"] + acc["lostMs"] == duration
            matching_offline.append({"start": report["startedAt"], "end": report["endedAt"],
                                     "deadline": report["deadline"], "fishingMs": acc["fishingMs"],
                                     "pausedMs": acc["pausedMs"], "lostMs": acc["lostMs"]})
            offline["reports"] += 1
            for key in ("fishingMs", "pausedMs", "lostMs"):
                offline[key] += acc[key]
        elif kind in ("anomaly", "advance-error"):
            verified["errors"] += 1
    return {"audit": dict(verified), "confirmed_cash_by_reason": dict(cash), "last_domain_delta_cash": delta_cash,
            "actual_offline_reports": dict(offline), "intervals": matching_offline, "max_offline_slice_terminals": max_slice,
            "old_diff_red_slices": red_slices, "confirmed": latest, "remaining_provisional_rows": len(pending)}


def signature(trace: Path, through_midnight=False):
    hasher = hashlib.sha256()
    count = 0
    for row in rows(trace):
        if row["kind"] == "input":
            # Each record carries its independently registered scenario ID and duration.
            continue
        done = through_midnight and row["kind"] == "login" and row["at"] == 86_400_000
        if done:
            row.pop("final")
        hasher.update(json.dumps(row, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8") + b"\n")
        count += 1
        if done:
            return {"sha256": hasher.hexdigest(), "rows": count, "complete": True}
    return {"sha256": hasher.hexdigest(), "rows": count, "complete": not through_midnight}


def inspect(root: Path):
    ran = {}
    for folder in sorted(root.iterdir()):
        meta = folder / "summary.json"
        if not meta.is_file():
            continue
        summary = json.loads(meta.read_text(encoding="utf-8"))
        trace = folder / "trace.jsonl"
        assert trace.stat().st_size == summary["bytes"]
        assert digest(trace) == summary["traceSha256"]
        try:
            audit_result = audit(trace)
        except (AssertionError, KeyError, ValueError) as error:
            audit_result = {"error": repr(error)}
        ran[folder.name] = {"summary": summary, "independent_trace_audit": audit_result}
    comparisons = {}
    for cases, prefix in [(["a3-d01", "a3-d02", "a3-d03"], False), (["a3-h05", "a3-h07"], True)]:
        if all(case in ran for case in cases):
            signatures = [signature(root / case / "trace.jsonl", prefix) for case in cases]
            comparisons["/".join(cases)] = {"signatures": signatures, "equal": all(s == signatures[0] for s in signatures)}
    return {"runs": ran, "comparisons": comparisons}


if __name__ == "__main__":
    print(json.dumps(inspect(Path(sys.argv[1])), ensure_ascii=True, indent=2))
