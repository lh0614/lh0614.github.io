import { KnowledgeReference } from './types'

export const guideSections = ['attributes', 'increments', 'qrll', 'money', 'yxgz', 'lssm', 'last']

// 摘要来自现有攻略正文，不代表实时游戏数据；规则建议与引用原文在回答中分开展示。
export const knowledgeBase: KnowledgeReference[] = [
  {
    id: 'attributes-basic',
    title: '属性说明',
    section: 'attributes',
    excerpt: '基础属性包括攻击、防御、生命和敏捷；基础伤害为攻击减防御，敏捷影响出手先后。',
  },
  {
    id: 'attributes-probability',
    title: '战斗属性与概率',
    section: 'attributes',
    excerpt: '实际概率 = 暴击率 - 对方抗暴击 + 无视抗性；击晕和闪避上限为 80%。',
  },
  {
    id: 'increments',
    title: '增减伤说明',
    section: 'increments',
    excerpt: '增减伤共同存在时，可先按（攻击-防御）×（1+增伤-减伤）估算。',
  },
  {
    id: 'spirit-healing',
    title: '强弱灵/疗说明',
    section: 'qrll',
    excerpt: '强弱灵主要影响灵兽，强弱疗影响奶宠、角色治疗和复活回血等治疗效果。',
  },
  {
    id: 'budget',
    title: '氪金说明',
    section: 'money',
    excerpt:
      '原攻略提醒不要冲动充值，并列举瓶桃礼包、基金等资源选择；礼包价格和收益需在游戏内核实。',
  },
  {
    id: 'rules',
    title: '游戏规则说明',
    section: 'yxgz',
    excerpt: '原攻略在氪度接近、玄仙以前的条件下，将瓶桃列为高优先级资源，桃子优先于瓶子。',
  },
  {
    id: 'beasts',
    title: '灵兽技能',
    section: 'lssm',
    excerpt:
      '应龙优先强灵；青龙强弱疗优先于强化爆伤；鸾鸟强疗＞强灵＞弱疗；王八强疗＝强灵；凤凰兼顾弱疗。',
  },
  {
    id: 'community',
    title: '写在最后',
    section: 'last',
    excerpt: '原攻略倡导积极参与团体活动、保持凝聚力，并以玩得开心为前提。',
  },
]

const keywordRules: Array<{ pattern: RegExp; ids: string[] }> = [
  { pattern: /暴击|抗暴|击晕|闪避|概率/, ids: ['attributes-probability'] },
  { pattern: /敏捷|出手|攻击|防御|生命|属性/, ids: ['attributes-basic'] },
  { pattern: /伤害|增减|增伤|减伤|破甲|格挡/, ids: ['increments', 'attributes-basic'] },
  { pattern: /强灵|弱灵|强疗|弱疗|治疗|回血/, ids: ['spirit-healing'] },
  { pattern: /灵兽|应龙|青龙|鸾鸟|凤凰|王八|玄武|技能/, ids: ['beasts', 'spirit-healing'] },
  { pattern: /氪金|充值|预算|平民|资源/, ids: ['budget', 'rules'] },
  { pattern: /规则|境界|桃|瓶|养成/, ids: ['rules'] },
  { pattern: /团体|活动参与|凝聚|道友/, ids: ['community'] },
]

export function findKnowledge(question: string, limit = 3): KnowledgeReference[] {
  const ids = keywordRules
    .filter(rule => rule.pattern.test(question))
    .flatMap(rule => rule.ids)
    .filter((id, index, all) => all.indexOf(id) === index)

  return ids
    .map(id => knowledgeBase.find(item => item.id === id))
    .filter((item): item is KnowledgeReference => Boolean(item))
    .slice(0, limit)
}
