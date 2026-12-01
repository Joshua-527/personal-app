/* 上岸系统 · 首次打开时写入全景看板（只写一次，之后可随意改删） */
(function () {
  const DB = window.DB;

  const PANORAMA = [
    { domain: '财务·搞钱', title: '还清债务，不再为钱焦虑', kpi: '月入 1 万 → 3 万 → 10 万', desc: '先看清欠多少、每月要花多少，再跑出第一笔收入，然后按月入阶梯往上走。', sub: [
      { title: '止血——盘清财务', tasks: ['列债务：欠谁、欠多少、利率', '列每月固定支出', '列现金：手里还剩多少'] },
      { title: '现金流——跑出第一笔收入', tasks: ['零资金：AI 接单（帮人上架 / 写内容 / 代运营）', '低资金：无货源带货（小红书 / 抖音 / 视频号）', '等现金流：跨境开店（Temu / TikTok / SHEIN / 亚马逊 / Ozon / Takealot / 美客多 / Etsy / 独立站）'] },
      { title: '上岸——月入阶梯还债', tasks: [] }
    ]},
    { domain: '事业·电商', title: '建一份能自动运转的电商生意', kpi: '用 AI 替换重复劳动', desc: '平台先跑通一个，再把上架、内容、客服交给 AI。', sub: [
      { title: '跨境平台', tasks: ['Temu / TikTok / SHEIN / 亚马逊', 'Ozon / Takealot / 美客多 / Etsy / 独立站'] },
      { title: 'AI 自动化', tasks: ['上架 / 内容 / 运营 / 客服，全流程'] },
      { title: '国内电商', tasks: ['淘宝 / 拼多多 / 视频号 / 快手'] }
    ]},
    { domain: '个人·重建', title: '戒掉拖垮你的恶习，找回自律、专注和自信', kpi: '30 天专注一件事', desc: '先把作息稳住，再谈效率。', sub: [
      { title: '戒恶习', tasks: ['熬夜 / 无节制购物 / 刷抖音 / 手淫 / 作息紊乱 / 浪费时间'] },
      { title: '自律与效率', tasks: ['军事化自律', '注意力管理', '提高效率'] },
      { title: '心态与聚焦', tasks: ['除自卑', '砍掉可做可不做的事', '30 天专注一件事'] }
    ]},
    { domain: '学习·成长', title: '把 AI 变成生产力，补上商业基本功', kpi: '能独立完成一个小项目', desc: '边做边学，不做纯输入。', sub: [
      { title: '技能', tasks: ['AI 熟练使用', '外贸 / 外语 / 财税 / 商业'] },
      { title: '方法', tasks: ['找对标，像素级模仿', '自媒体 / 内容生产'] }
    ]},
    { domain: '社交·表达', title: '能自信地说话，经营婚姻和关系，外表体面', kpi: '每周一次真实表达', desc: '声音大一点，先把第一句说完整。', sub: [
      { title: '关系', tasks: ['婚姻', '交友'] },
      { title: '表达', tasks: ['自信 / 说话训练 / 改口头禅', '表达力（声音小、对多人语无伦次）'] },
      { title: '外表体态', tasks: ['圆肩驼背 / 头前倾', '护肤'] }
    ]},
    { domain: '信仰', title: '熟读圣经，待人接物有耶稣样式', kpi: '每天一章', desc: '读到、讲出来、做到。', sub: [
      { title: '读经与行道', tasks: ['熟读圣经', '经文能讲出来', '爱人如己'] }
    ]}
  ];

  function maybeSeed() {
    if (DB.list('goal').length) return false;
    PANORAMA.forEach(function (item) {
      const big = DB.create('goal', { title: item.title, type: '大目标', domain: item.domain, description: item.desc, kpi: item.kpi, progress: 0 });
      item.sub.forEach(function (sub) {
        const small = DB.create('goal', { title: sub.title, type: '小目标', parentId: big.id, domain: item.domain, progress: 0 });
        sub.tasks.forEach(function (title) { DB.create('task', { title: title, goalId: small.id, category: '其他', priority: '中' }); });
      });
    });
    return true;
  }

  window.SEED = { panorama: PANORAMA, maybeSeed: maybeSeed };
})();
