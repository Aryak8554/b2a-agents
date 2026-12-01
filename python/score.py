"""Phase I helper. Same rules as src/lib/score.js. No database."""
import json
from pathlib import Path


def risk_score(dpd, missed_emi, broken_promises):
    score = 0
    reasons = []
    if dpd >= 60:
        score += 40
        reasons.append("60+ days overdue")
    elif dpd >= 30:
        score += 20
        reasons.append("30+ days overdue")
    if missed_emi >= 3:
        score += 30
        reasons.append("3 or more missed EMIs")
    if broken_promises > 0:
        score += 30
        reasons.append("Previous broken promise")
    level = "high" if score >= 60 else "low"
    return score, level, reasons


def main():
    path = Path(__file__).resolve().parent.parent / "src" / "data" / "customers.json"
    customers = json.loads(path.read_text(encoding="utf-8"))
    print("id\tname\tscore\tlevel\tdpd")
    for c in customers:
        score, level, _ = risk_score(c["dpd"], c["missedEmi"], c["brokenPromises"])
        print(f"{c['id']}\t{c['name']}\t{score}\t{level}\t{c['dpd']}")


if __name__ == "__main__":
    main()
