/* 全局默认配置。敏感信息只保存在用户浏览器，不写入源码。 */
(function (global) {
  'use strict';

  const DEFAULT_SETTING = {
    feishuWebhook: '',
    push: { task: true, finance: true, sleep: true, health: false },
    pushTimes: { daily: '09:00', weekly: '21:00' },
    sleepPlan: { wake: '07:30', sleep: '23:00' },
    timetablePush: true,
    timetableDays: [1, 2, 3, 4, 5, 6],
    theme: 'ink',
    cloudUrl: 'https://rxmpdyklmnojqgyqirgt.supabase.co',
    cloudKey: 'sb_publishable_XO9FsbsyKxrdJMA3Y_ZiJQ_LkNIiAfP',
    autoSync: true
  };

  const TASK_STATUS = ['待完成', '进行中', '已完成', '已删除'];
  const PRIORITIES = ['高', '中', '低'];
  const CATEGORIES = ['学习', '工作', '生活', '财务', '健康', '上岸', '其他'];
  const TXN_TYPES = ['收入', '支出'];
  const TXN_CATEGORIES = ['工资', '副业', '奖金', '生活费', '学习', '交通', '居住', '医疗', '还款', '其他'];
  const EXERCISE_TYPES = ['走步', '肩颈', '腰', '腹', '其他'];
  const MILESTONES = [
    { label: '第一笔收入', target: 1 },
    { label: '月入 1 万', target: 10000 },
    { label: '月入 3 万', target: 30000 },
    { label: '月入 10 万', target: 100000 }
  ];

  // 每日时间表（周一至周六，北京时间）—— 作息管理展示 + 定时推送的唯一数据源
  const TIMETABLE = [
    { time: '09:00', end: '09:45', title: '工作单元 1', kind: 'work', desc: '处理最重要、最复杂的脑力任务（写作 / 编程 / 策划）。' },
    { time: '09:45', end: '09:55', title: '短休息 1', kind: 'rest', desc: '绝对离开工位：接水、远眺窗外、简单伸展。' },
    { time: '09:55', end: '10:40', title: '工作单元 2', kind: 'work', desc: '继续上午核心任务，或处理次优先级工作。' },
    { time: '10:40', end: '10:50', title: '短休息 2', kind: 'rest', desc: '上厕所、走动一下，避免看手机。' },
    { time: '10:50', end: '11:35', title: '工作单元 3', kind: 'work', desc: '上午核心任务收尾，或开始需要协作的工作。' },
    { time: '11:35', end: '11:50', title: '短休息 3', kind: 'rest', desc: '为午餐做准备，整理桌面，让大脑放松。' },
    { time: '11:50', end: '13:00', title: '午休 70 分钟', kind: 'rest', desc: '务必离开工作环境：吃饭、散步、冥想、轻度阅读。' },
    { time: '13:00', end: '13:45', title: '工作单元 4', kind: 'work', desc: '中等难度任务（邮件回复、常规事务），温和启动。' },
    { time: '13:45', end: '14:00', title: '长休息 15 分钟', kind: 'rest', desc: '拉伸或眼保健操；下楼走走；吃水果补充能量。' },
    { time: '14:00', end: '14:45', title: '工作单元 5', kind: 'work', desc: '处理需要创造力的任务，或开始新项目模块。' },
    { time: '14:45', end: '14:55', title: '短休息 4', kind: 'rest', desc: '活动肩颈，深呼吸，补充水分。' },
    { time: '14:55', end: '15:40', title: '工作单元 6', kind: 'work', desc: '沟通类工作（会议、电话）或重复性任务。' },
    { time: '15:40', end: '15:50', title: '短休息 5', kind: 'rest', desc: '短暂放空，可以听音乐，但不要陷进社交媒体。' },
    { time: '15:50', end: '16:35', title: '工作单元 7', kind: 'work', desc: '整理与计划：汇总当天进展，列出明日待办。' },
    { time: '16:35', end: '16:50', title: '短休息 6', kind: 'rest', desc: '最后一次能量补充，决定是否进入加班或学习单元。' },
    { time: '16:50', end: '17:35', title: '工作单元 8（弹性）', kind: 'flex', desc: '非强制：处理突发事务、低能量学习，或提前结束工作。' },
    { time: '17:35', end: '17:40', title: '每日复盘', kind: 'review', desc: '1 分钟记录「今日成果」与「明日一件要事」，然后心理上彻底下班。' }
  ];
  const TRAINING = [
    { part: '肩颈', title: '3 分钟颈肩放松', duration: 3, url: 'https://www.bilibili.com/' },
    { part: '腰', title: '5 分钟腰部舒缓', duration: 5, url: 'https://www.bilibili.com/' },
    { part: '腹', title: '8 分钟核心激活', duration: 8, url: 'https://www.bilibili.com/' },
    { part: '其他', title: '20 分钟户外走步', duration: 20, url: '' }
  ];

  global.APP_CONFIG = { DEFAULT_SETTING, TASK_STATUS, PRIORITIES, CATEGORIES, TXN_TYPES, TXN_CATEGORIES, EXERCISE_TYPES, MILESTONES, TRAINING, TIMETABLE };
})(window);
