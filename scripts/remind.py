#!/usr/bin/env python3
"""上岸系统 · 定时提醒脚本（GitHub Actions 和本地都能跑）

用法：
  python3 scripts/remind.py --dry-run        # 只打印要发的消息，不真的发
  python3 scripts/remind.py                  # 今日提醒
  python3 scripts/remind.py --weekly         # 本周回顾

需要的环境变量：
  SUPABASE_URL    https://xxxx.supabase.co
  SUPABASE_KEY    sb_publishable_...
  FEISHU_WEBHOOK  https://open.feishu.cn/open-apis/bot/v2/hook/xxxx
"""
import argparse
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta

TZ_OFFSET_HOURS = 8  # 北京时间


def now_bj():
    return datetime.utcnow() + timedelta(hours=TZ_OFFSET_HOURS)


def supabase_get(entity, extra=""):
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_KEY", "")
    if not url or not key:
        return None, "未配置 SUPABASE_URL / SUPABASE_KEY"
    query = "/rest/v1/records?select=id,entity,data&entity=eq." + urllib.parse.quote(entity) + extra
    request = urllib.request.Request(url + query, headers={"apikey": key, "Authorization": "Bearer " + key})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            rows = json.loads(response.read().decode("utf-8"))
        return [row.get("data") or {} for row in rows], None
    except Exception as error:  # 网络或表不存在
        return None, str(error)


def pick_today_tasks(tasks):
    today = now_bj().strftime("%Y-%m-%d")
    active = [t for t in tasks if t.get("status") not in ("已完成", "已删除")]
    due = [t for t in active if str(t.get("dueDate") or "") <= today]
    order = {"高": 0, "中": 1, "低": 2}
    due.sort(key=lambda t: (order.get(t.get("priority"), 3), str(t.get("dueDate") or "")))
    return due


def build_daily(tasks, txns):
    today = now_bj()
    due = pick_today_tasks(tasks)
    lines = ["【上岸系统 · 今日提醒】" + today.strftime("%m月%d日") + " 星期" + "一二三四五六日"[today.weekday()]]
    if due:
        lines.append("今天还有 %d 件待办，做一件就很棒：" % len(due))
        for task in due[:8]:
            flag = "!!! " if task.get("priority") == "高" else "· "
            lines.append(flag + str(task.get("title") or "")[:40])
        if len(due) > 8:
            lines.append("…… 还有 %d 件" % (len(due) - 8))
    else:
        lines.append("今天没有到期的待办。给自己安排一件小事也算数。")

    month = today.strftime("%Y-%m")
    month_rows = [t for t in txns if str(t.get("date") or "").startswith(month)]
    income = sum(float(t.get("amount") or 0) for t in month_rows if t.get("type") == "收入")
    expense = sum(float(t.get("amount") or 0) for t in month_rows if t.get("type") == "支出")
    lines.append("本月结余 ¥%.2f（收入 ¥%.2f · 支出 ¥%.2f）" % (income - expense, income, expense))
    return "\n".join(lines)


def build_weekly(tasks, txns):
    today = now_bj()
    monday = today - timedelta(days=today.weekday())
    start = monday.strftime("%Y-%m-%d")
    done = [t for t in tasks if t.get("status") == "已完成" and str(t.get("completedAt") or "")[:10] >= start]
    month = today.strftime("%Y-%m")
    month_rows = [t for t in txns if str(t.get("date") or "").startswith(month)]
    income = sum(float(t.get("amount") or 0) for t in month_rows if t.get("type") == "收入")
    expense = sum(float(t.get("amount") or 0) for t in month_rows if t.get("type") == "支出")
    lines = ["【上岸系统 · 本周回顾】" + start + " ~ " + today.strftime("%m月%d日")]
    lines.append("本周完成 %d 件事。" % len(done))
    for task in done[:6]:
        lines.append("✓ " + str(task.get("title") or "")[:40])
    lines.append("本月结余 ¥%.2f（收入 ¥%.2f · 支出 ¥%.2f）" % (income - expense, income, expense))
    lines.append("下周挑一件最重要的事就够了。")
    return "\n".join(lines)


def send_feishu(text, dry_run):
    if dry_run:
        print(text)
        return True
    webhook = os.environ.get("FEISHU_WEBHOOK", "").strip()
    if not webhook:
        print("[跳过] 未配置 FEISHU_WEBHOOK，消息内容如下：\n" + text)
        return True
    body = json.dumps({"msg_type": "text", "content": {"text": text}}).encode("utf-8")
    request = urllib.request.Request(webhook, data=body, headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(request, timeout=20) as response:
        result = json.loads(response.read().decode("utf-8") or "{}")
    if result.get("code") not in (0, None):
        print("飞书返回失败：" + json.dumps(result, ensure_ascii=False))
        return False
    print("已发送")
    return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--weekly", action="store_true", help="发本周回顾")
    parser.add_argument("--dry-run", action="store_true", help="只打印，不发送")
    args = parser.parse_args()

    tasks, error = supabase_get("task")
    txns, error2 = supabase_get("txn")
    if error:
        print("[警告] 读取任务失败：" + error)
    if error2:
        print("[警告] 读取流水失败：" + error2)
    text = build_weekly(tasks or [], txns or []) if args.weekly else build_daily(tasks or [], txns or [])
    ok = send_feishu(text, args.dry_run)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
