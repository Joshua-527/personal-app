/* 全局默认配置。敏感信息只保存在用户浏览器，不写入源码。 */
(function (global) {
  'use strict';

  const DEFAULT_SETTING = {
    feishuWebhook: '',
    push: { task: true, finance: true, sleep: true, health: false },
    pushTimes: { daily: '09:00', weekly: '21:00' },
    sleepPlan: { wake: '07:30', sleep: '23:00' },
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
  const TRAINING = [
    { part: '肩颈', title: '3 分钟颈肩放松', duration: 3, url: 'https://www.bilibili.com/' },
    { part: '腰', title: '5 分钟腰部舒缓', duration: 5, url: 'https://www.bilibili.com/' },
    { part: '腹', title: '8 分钟核心激活', duration: 8, url: 'https://www.bilibili.com/' },
    { part: '其他', title: '20 分钟户外走步', duration: 20, url: '' }
  ];

  global.APP_CONFIG = { DEFAULT_SETTING, TASK_STATUS, PRIORITIES, CATEGORIES, TXN_TYPES, TXN_CATEGORIES, EXERCISE_TYPES, MILESTONES, TRAINING };
})(window);
