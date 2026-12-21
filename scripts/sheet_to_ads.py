#!/usr/bin/env python3
"""구글시트(웹에 게시한 CSV) → data/ads.json

환경변수 SHEET_CSV_URL 에 '웹에 게시' 한 RAW 탭의 CSV 주소를 넣어 실행해요.
열 이름(헤더)으로 찾기 때문에 열 순서는 달라도 돼요. 파이썬 기본 라이브러리만 써요.
"""
import csv, io, json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "ads.json")
SETUP = os.path.join(ROOT, "data", "ad_setup.json")
URL = os.environ.get("SHEET_CSV_URL", "").strip()

COLS = {
    "date": ["일자", "날짜", "date"],
    "camp": ["캠페인", "캠페인명"],
    "adset": ["광고세트명", "광고세트"],
    "ad": ["광고명", "소재키"],
    "imp": ["노출"],
    "clk": ["클릭"],
    "cost": ["광고비", "광고비(net)", "광고비(Net)"],
    "db": ["총DB", "DB"],
    "db_m": ["남성DB"],
    "db_f": ["여성DB"],
    "rsv": ["예약DB"],
    "pay": ["결제수", "결제"],
    "fee": ["가입비"],
}
REQUIRED = ["date", "camp", "ad", "imp", "clk", "cost"]
INT_FIELDS = ["imp", "clk", "db", "db_m", "db_f", "rsv", "pay"]


def fail(msg):
    print("::error::" + msg)
    sys.exit(1)


def norm(h):
    return re.sub(r"\s+", "", str(h or "")).lower()


def num(v):
    s = str(v).strip().replace(",", "").replace("₩", "").replace("%", "")
    if s in ("", "-", "—", "N/A", "#N/A", "#DIV/0!", "#VALUE!"):
        return 0.0
    return float(s)


def parse_date(v):
    nums = re.findall(r"\d+", str(v))
    if len(nums) < 3:
        raise ValueError(v)
    a, b, c = nums[0], nums[1], nums[2]
    if len(a) == 4:
        y, m, d = int(a), int(b), int(c)
    elif len(c) == 4:
        m, d, y = int(a), int(b), int(c)
    else:
        raise ValueError(v)
    if not (1 <= m <= 12 and 1 <= d <= 31):
        raise ValueError(v)
    return "%04d-%02d-%02d" % (y, m, d)


def read_csv_text():
    if not URL:
        fail("SHEET_CSV_URL 이 비어 있어요. 저장소 Settings → Secrets and variables → Actions 에 시트 CSV 주소를 넣어 주세요.")
    req = urllib.request.Request(URL, headers={"User-Agent": "gayeon-dashboard-updater"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read().decode("utf-8-sig")
    except Exception as e:
        fail("시트를 불러오지 못했어요: %s" % e)


def main():
    text = read_csv_text()
    if text.lstrip().lower().startswith("<!doctype html") or "<html" in text[:200].lower():
        fail("CSV가 아니라 웹페이지가 내려왔어요. 시트를 '웹에 게시'(CSV 형식)했는지, 주소가 맞는지 확인해 주세요.")
    rows = list(csv.reader(io.StringIO(text)))
    if not rows:
        fail("시트가 비어 있어요.")
    header = [norm(h) for h in rows[0]]
    idx = {}
    for field, candidates in COLS.items():
        for candidate in candidates:
            if norm(candidate) in header:
                idx[field] = header.index(norm(candidate))
                break
    missing = [field for field in REQUIRED if field not in idx]
    if missing:
        fail("시트에 필요한 열이 없어요: %s (찾은 헤더: %s)" % (", ".join(missing), ", ".join(rows[0])))

    def cell(row, field):
        i = idx.get(field)
        return row[i] if i is not None and i < len(row) else ""

    out, seen = [], {}
    for n, row in enumerate(rows[1:], start=2):
        ad = cell(row, "ad").strip()
        raw_date = cell(row, "date").strip()
        if not ad and not raw_date:
            continue
        if not ad or not raw_date:
            continue
        try:
            date = parse_date(raw_date)
        except ValueError:
            fail("%d행: 일자를 읽지 못했어요 (%r)." % (n, raw_date))
        camp = cell(row, "camp").strip()
        if camp.endswith("_con"):
            camp = camp[:-4]
        try:
            v = {field: int(round(num(cell(row, field)))) for field in INT_FIELDS}
            rec = {
                "date": date, "camp": camp, "adset": cell(row, "adset").strip(), "ad": ad,
                "imp": v["imp"], "clk": v["clk"], "cost": round(num(cell(row, "cost")), 2),
                "db": v["db"], "db_m": v["db_m"], "db_f": v["db_f"],
                "rsv": v["rsv"], "pay": v["pay"], "fee": round(num(cell(row, "fee")), 2),
            }
        except ValueError as e:
            fail("%d행: 숫자를 읽지 못했어요 (%s)." % (n, e))
        key = (date, ad)
        if key in seen:
            p = seen[key]
            if rec["cost"] > 0 and p["cost"] == 0: p["camp"], p["adset"] = rec["camp"], rec["adset"]
            for f in ("imp", "clk", "cost", "db", "db_m", "db_f", "rsv", "pay", "fee"): p[f] = round(p[f] + rec[f], 2)
            continue
        seen[key] = rec
        out.append(rec)

    if not out:
        fail("읽은 데이터 행이 0개예요. 헤더 아래에 데이터가 있는지 확인해 주세요.")
    out.sort(key=lambda x: x["date"])
    old = []
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            old = json.load(f)
    if len(out) < len(old) and os.environ.get("ALLOW_SHRINK") != "1":
        fail("새 데이터(%d행)가 기존(%d행)보다 적어요. 시트가 일부만 들어갔을 수 있어 덮어쓰지 않았어요. 의도한 거라면 ALLOW_SHRINK=1 로 실행하세요." % (len(out), len(old)))

    if os.path.exists(SETUP):
        with open(SETUP, encoding="utf-8") as f:
            known = {s["ad"] for s in json.load(f)}
        for ad in sorted({r["ad"] for r in out} - known):
            print("::warning::광고 세팅(ad_setup.json)에 없는 광고명이에요: %s" % ad)

    new_text = json.dumps(out, ensure_ascii=False)
    old_text = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
    dates = sorted({r["date"] for r in out})
    totals = {k: sum(r[k] for r in out) for k in ("imp", "clk", "cost", "db", "rsv", "pay", "fee")}
    print("행 %d개 · 기간 %s ~ %s · 광고 %d개" % (len(out), dates[0], dates[-1], len({r["ad"] for r in out})))
    print("합계: " + ", ".join("%s %s" % (k, round(v, 2)) for k, v in totals.items()))
    if new_text == old_text:
        print("변경 없음")
        return
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(new_text)
    print("data/ads.json 을 갱신했어요.")


if __name__ == "__main__":
    main()
