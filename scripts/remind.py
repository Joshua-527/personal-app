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



# 每日时间表（北京时间，周一至周六）—— 与 shared/config.js 的 TIMETABLE 保持一致
TIMETABLE = [
    ("09:00", "09:45", "工作单元 1", "处理最重要、最复杂的脑力任务（写作 / 编程 / 策划）。"),
    ("09:45", "09:55", "短休息 1", "绝对离开工位：接水、远眺窗外、简单伸展。"),
    ("09:55", "10:40", "工作单元 2", "继续上午核心任务，或处理次优先级工作。"),
    ("10:40", "10:50", "短休息 2", "上厕所、走动一下，避免看手机。"),
    ("10:50", "11:35", "工作单元 3", "上午核心任务收尾，或开始需要协作的工作。"),
    ("11:35", "11:50", "短休息 3", "为午餐做准备，整理桌面，让大脑放松。"),
    ("11:50", "13:00", "午休 70 分钟", "务必离开工作环境：吃饭、散步、冥想、轻度阅读。"),
    ("13:00", "13:45", "工作单元 4", "中等难度任务（邮件回复、常规事务），温和启动。"),
    ("13:45", "14:00", "长休息 15 分钟", "拉伸或眼保健操；下楼走走；吃水果补充能量。"),
    ("14:00", "14:45", "工作单元 5", "处理需要创造力的任务，或开始新项目模块。"),
    ("14:45", "14:55", "短休息 4", "活动肩颈，深呼吸，补充水分。"),
    ("14:55", "15:40", "工作单元 6", "沟通类工作（会议、电话）或重复性任务。"),
    ("15:40", "15:50", "短休息 5", "短暂放空，可以听音乐，但不要陷进社交媒体。"),
    ("15:50", "16:35", "工作单元 7", "整理与计划：汇总当天进展，列出明日待办。"),
    ("16:35", "16:50", "短休息 6", "最后一次能量补充，决定是否进入加班或学习单元。"),
    ("16:50", "17:35", "工作单元 8（弹性）", "非强制：处理突发事务、低能量学习，或提前结束工作。"),
    ("17:35", "17:40", "每日复盘", "用 1 分钟记录「今日成果」与「明日一件要事」，然后心理上彻底下班。"),
]

def minutes_of(hm):
    hour, minute = hm.split(":")
    return int(hour) * 60 + int(minute)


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



def setting_flag(name, default=True):
    """读取云端 setting（entity=setting）里的开关。"""
    rows, error = supabase_get("setting")
    if error or not rows:
        return default
    for row in rows:
        if name in row:
            return bool(row.get(name))
    return default


def pick_node(now, tolerance=20):
    """返回 (node, 迟到的分钟数)；没有合适的节点则返回 (None, None)。"""
    current = now.hour * 60 + now.minute
    found, lag = None, None
    for node in TIMETABLE:
        start = minutes_of(node[0])
        diff = current - start
        if 0 <= diff <= tolerance:
            found, lag = node, diff
    return found, lag


def build_timetable(node, lag, tasks):
    start, end, title, desc = node
    lines = ["【上岸系统 · 时间表】" + start + "–" + end + "  " + title]
    lines.append(desc)
    if node[0] == "09:00":
        due = pick_today_tasks(tasks)
        if due:
            lines.append("")
            lines.append("今天还有 %d 件待办：" % len(due))
            for task in due[:3]:
                lines.append("· " + str(task.get("title") or "")[:30])
    if lag and lag >= 8:
        lines.append("（这条提醒晚了 %d 分钟，GitHub 定时任务有延迟属正常）" % lag)
    lines.append("—— 周一到周六，每到一个节点提醒一次。")
    return "\n".join(lines)

def supabase_post(record):
    """写入一条记录（用于「这个节点已推送过」的去重）。"""
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_KEY", "")
    if not url or not key:
        return False, "未配置 SUPABASE_URL / SUPABASE_KEY"
    body = json.dumps(record).encode("utf-8")
    request = urllib.request.Request(
        url + "/rest/v1/records",
        data=body,
        method="POST",
        headers={"apikey": key, "Authorization": "Bearer " + key,
                 "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates"},
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return 200 <= response.status < 300, None
    except Exception as error:
        return False, str(error)


def already_sent(slot_id):
    """云端 notification 里有没有这个节点。"""
    rows, error = supabase_get("notification")
    if error or not rows:
        return False
    return any(str(row.get("id") or "").endswith(slot_id) for row in rows)


def mark_sent(slot_id, title, start):
    today = now_bj().strftime("%Y-%m-%d")
    record = {"id": "slot_" + today + "_" + start.replace(":", ""), "entity": "notification",
              "data": {"id": "slot_" + today + "_" + start.replace(":", ""), "type": "timetable",
                       "date": today, "time": start, "title": title, "time_raw": start}}
    ok, error = supabase_post(record)
    if not ok:
        print("[警告] 去重标记写入失败：" + str(error))
    return ok


def tick(dry_run):
    """兜底模式：每 15 分钟跑一次，把「刚开始 25 分钟内、还没发过」的节点补发出去。"""
    now = now_bj()
    if now.weekday() >= 6 and not dry_run:
        print("[跳过] 周日不推时间表")
        return 0
    current = now.hour * 60 + now.minute
    tasks, error = supabase_get("task")
    if error:
        print("[警告] 读取任务失败：" + error)
    sent = 0
    for node in TIMETABLE:
        start = minutes_of(node[0])
        diff = current - start
        if not (0 <= diff <= 25):
            continue
        slot_id = "slot_" + now.strftime("%Y-%m-%d") + "_" + node[0].replace(":", "")
        if not dry_run and already_sent(node[0].replace(":", "")):
            continue
        ok = send_feishu(build_timetable(node, diff, tasks or []), dry_run)
        if not ok:
            continue
        sent += 1
        if not dry_run:
            mark_sent(slot_id, node[2], node[0])
    if not sent:
        print("[跳过] 没有到点的节点")
    return 0


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--weekly", action="store_true", help="发本周回顾")
    parser.add_argument("--timetable", action="store_true", help="按每日时间表推送当前节点")
    parser.add_argument("--tick", action="store_true", help="兜底模式：补发 25 分钟内到点且未推送过的节点")
    parser.add_argument("--dry-run", action="store_true", help="只打印，不发送")
    args = parser.parse_args()

    if args.tick:
        return tick(args.dry_run)

    if args.timetable:
        if not setting_flag("timetablePush", True):
            print("[跳过] 时间表推送已在设置里关闭")
            return 0
        node, lag = pick_node(now_bj())
        if not node:
            print("[跳过] 当前不在任何时间表节点的窗口内")
            return 0
        tasks, error = supabase_get("task")
        if error:
            print("[警告] 读取任务失败：" + error)
        ok = send_feishu(build_timetable(node, lag, tasks or []), args.dry_run)
        return 0 if ok else 1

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
