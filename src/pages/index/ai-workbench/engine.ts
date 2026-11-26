import { AnalysisRequest, AnalysisResult, RoleProfile } from './types'
import { findKnowledge } from './knowledge'

const scenarioNames = { guide: '攻略问答', attributes: '属性分析', growth: '养成规划' }

// 档案是用户文本，不允许其在 Markdown 中插入图片、HTML 或伪造标题。
export function escapeMarkdown(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/([\\`*_{}[\]()#+.!|:@])/g, '\\$1')
    .replace(/[\r\n]+/g, ' / ')
}

const metrics = ['攻击', '防御', '生命', '敏捷', '暴击', '抗暴击', '增伤', '减伤', '强灵', '强疗']

function statValue(text: string, metric: string) {
  const match = text.match(
    new RegExp(
      `(?:^|[，,；;\\s])${metric}(?:率)?\\s*[:：=]?\\s*(\\d+(?:\\.\\d+)?)\\s*(亿|万|%|％)?(?=$|[，,；;\\s])`
    )
  )
  if (!match) return null
  const value = Number(match[1]) * (match[2] === '亿' ? 1e8 : match[2] === '万' ? 1e4 : 1)
  return Number.isFinite(value) ? { value, percent: /[%％]/.test(match[2] ?? '') } : null
}

export function compareStats(profile: RoleProfile): string[] {
  const gaps = metrics.flatMap(metric => {
    const current = statValue(profile.currentStats, metric)
    const target = statValue(profile.targetStats, metric)
    if (!current || !target || current.percent !== target.percent) return []
    const gap = Number((target.value - current.value).toFixed(4))
    return [
      {
        priority: target.value > 0 ? gap / target.value : 0,
        text: `${metric}：${current.value}${current.percent ? '%' : ''} → ${target.value}${
          target.percent ? '%' : ''
        }；${
          gap > 0 ? `距离目标还差 ${gap}${current.percent ? ' 个百分点' : ''}` : '已达到或超过目标'
        }`,
      },
    ]
  })
  return gaps.sort((a, b) => b.priority - a.priority).map(item => item.text)
}

function beastAdvice(text: string): string {
  if (/青龙/.test(text)) return '青龙通常围绕强弱疗或强化爆伤选择；原攻略将强弱疗排在强化爆伤之前。'
  if (/鸾鸟/.test(text)) return '鸾鸟优先强疗，其次强灵，再考虑弱疗；结合塑魂等级补足组合。'
  if (/凤凰/.test(text)) return '凤凰以强灵为主并兼顾弱疗，不应完全照搬纯强灵方案。'
  if (/王八|玄武/.test(text))
    return '原攻略中“王八”按强疗＝强灵＞弱灵＞弱疗选择；请核对游戏内灵兽名称。'
  if (/应龙/.test(text)) return '应龙优先强灵；已有金色强弱疗、弱灵技能可先保留，避免盲目洗练。'
  return '应龙偏强灵，青龙偏强弱疗，鸾鸟偏强疗；先明确灵兽名称与定位。'
}

function createCoreAdvice(question: string, profileRequest: boolean) {
  if (/暴击|抗暴/.test(question)) {
    return {
      conclusion: '先比较暴击、抗暴和无视抗性的有效差值，再决定是否继续堆暴击。',
      evidence: '实际暴击概率可按 `暴击率 - 对方抗暴击 + 无视抗性` 理解。',
      actions: ['记录常见对手的抗暴区间', '比较有效暴击差值，再决定是否调整投入'],
    }
  }
  if (/击晕|闪避|概率/.test(question)) {
    return {
      conclusion: '击晕、闪避不能无限堆高，原攻略给出的实际概率上限为 80%。',
      evidence: '属性说明明确区分面板数值与实际概率；80% 上限不应套用到所有战斗属性。',
      actions: ['记录对手对应抗性', '接近有效上限后，再比较其他属性的收益'],
    }
  }
  if (/敏捷|出手/.test(question)) {
    return {
      conclusion: '敏捷主要影响出手顺序，应围绕关键对手的先手门槛提升。',
      evidence: '原攻略以道法遇到先手蚀魂为例，说明先手会影响核心技能能否释放。',
      actions: ['确认流派是否依赖先手', '记录同层对手速度，再核对自己的敏捷差距'],
    }
  }
  if (/灵兽|应龙|青龙|鸾鸟|凤凰|王八|玄武|技能/.test(question)) {
    return {
      conclusion: beastAdvice(question),
      evidence: '原攻略分别列出了不同灵兽的技能优先级，不能一概按输出宠洗练。',
      actions: ['列出当前技能和塑魂等级', '优先替换与定位冲突的技能，保留暂时可用的稀有技能'],
    }
  }
  if (/强灵|弱灵|强疗|弱疗|治疗|回血/.test(question)) {
    return {
      conclusion: '区分强弱灵与强弱疗：前者作用于灵兽，后者作用于所有治疗效果。',
      evidence: '奶宠治疗同时受强弱灵差和强弱疗差影响，复活回血也受强弱疗影响。',
      actions: ['先区分伤害不足还是治疗不足', '比较对方弱灵、弱疗，再决定强化方向'],
    }
  }
  if (/伤害|攻击|防御|增减|破甲|格挡|属性/.test(question)) {
    return {
      conclusion: '先算基础攻防差，再检查增减伤和抗性，不只看面板战力。',
      evidence:
        '基础估算为 `攻击 - 防御`；增减伤共同存在时可用 `基础伤害 ×（1+增伤-减伤）`。这不是完整实战结算器。',
      actions: ['记录自己的攻击和目标防御', '核对增伤与对方减伤，保留同一对手的实战记录'],
    }
  }
  if (/氪金|充值|预算|资源|平民|桃|瓶|规则|养成/.test(question)) {
    return {
      conclusion: '先锁定可承受的预算上限，再按境界和当前缺口分配资源。',
      evidence: '原攻略在氪度接近、玄仙以前的条件下优先瓶桃；该条件不能直接推广到所有境界和版本。',
      actions: [
        '先用免费日常资源补核心缺口',
        '满足原攻略条件时比较瓶桃收益，活动价格需自行核实',
        '剩余预算先保留，不因排名冲动消费',
      ],
    }
  }
  if (/团体|活动参与|凝聚|道友/.test(question)) {
    return {
      conclusion: '团体活动优先保证参与和协作，以玩得开心为前提。',
      evidence: '原攻略强调凝聚力，而非单纯追求个人战力。',
      actions: ['确认团体活动时间', '与队友分工，避免重复消耗资源'],
    }
  }
  return {
    conclusion: profileRequest
      ? '先对齐当前配置与目标，按可确认的差距逐项调整，不盲目平均投入。'
      : '不确定：当前知识库没有覆盖这个问题，无法给出可靠的具体结论。',
    evidence: '本地规则不能理解所有自然语言，也没有实时版本、礼包价格或对手数据。',
    actions: ['补充境界、流派与主要对手', '填写当前和目标配置，或选择一个已覆盖的攻略问题'],
  }
}

function profileAdvice(profile: RoleProfile): string[] {
  const advice: string[] = []
  if (/道法|先手|控制/.test(profile.build))
    advice.push('你的流派依赖先手：优先核对敏捷门槛和控制抗性。')
  if (/治疗|续航|生存/.test(profile.build))
    advice.push('你的流派侧重续航：优先核对强弱疗差，再比较输出投入。')
  if (profile.spiritBeast.trim()) advice.push(beastAdvice(profile.spiritBeast))
  if (profile.budget.trim()) {
    advice.push(
      /^(0(?:元)?|零氪|不氪|免费)(?:$|[，,\s/])/.test(profile.budget.trim())
        ? '预算为零：仅安排免费日常与库存资源，不推荐充值。'
        : `预算约束为“${escapeMarkdown(profile.budget)}”：先确认周期和必要开支，不默认花完预算。`
    )
  }
  const gaps = compareStats(profile)
  if (gaps.length) advice.unshift(`按相对目标差距优先核对：${gaps[0]}（不是实战收益排名）。`)
  if (!profile.currentStats.trim()) advice.push('缺少当前属性，暂时不能量化角色短板。')
  return advice
}

export function analyzeLocally(request: AnalysisRequest): AnalysisResult {
  const profileRequest = /档案|配置|方案|短板|优先级|规划|分析我|七天|一周/.test(request.question)
  const profileText = [
    request.profile.build,
    request.profile.spiritBeast,
    request.profile.currentStats,
  ].join(' ')
  const references = findKnowledge(`${request.question} ${profileRequest ? profileText : ''}`, 8)
  const advice = createCoreAdvice(request.question, profileRequest)
  const personalized = profileAdvice(request.profile)
  const concise = request.answerLength === 'concise'
  const detailed = request.answerLength === 'detailed'
  const sections = [
    `## ${scenarioNames[request.scenarioId]}建议`,
    `### 结论\n\n${advice.conclusion}`,
  ]
  if (personalized.length)
    sections.push(
      `### 角色诊断\n\n${personalized
        .slice(0, concise ? 2 : undefined)
        .map(item => `- ${item}`)
        .join('\n')}`
    )
  if (!concise) {
    const fields: Array<[string, string]> = [
      ['境界', request.profile.realm],
      ['流派', request.profile.build],
      ['灵兽', request.profile.spiritBeast],
    ]
    sections.push(
      `### 档案上下文\n\n${
        fields
          .filter(([, value]) => value.trim())
          .map(([label, value]) => `- ${label}：${escapeMarkdown(value)}`)
          .join('\n') || '尚未填写角色档案，按通用情况分析。'
      }`
    )
  }
  if (
    request.profile.currentStats ||
    request.profile.targetStats ||
    /对比|比较|方案/.test(request.question)
  ) {
    const gaps = compareStats(request.profile)
    sections.push(
      `### 配置对比\n\n- 当前：${
        escapeMarkdown(request.profile.currentStats) || '未填写'
      }\n- 目标：${escapeMarkdown(request.profile.targetStats) || '未填写'}\n\n${
        gaps.length
          ? gaps.map(item => `- ${item}`).join('\n')
          : '没有可比较的同名、同单位数值。请按“攻击 100万，敏捷 1200，暴击 50%”填写两套配置；自由文本只做定性参考。'
      }\n\n目标只是你的设定，不代表最佳搭配；缺少对手数据时不能预测胜率。`
    )
  }
  const referenceText = references
    .slice(0, concise ? 1 : undefined)
    .map(reference => `- 《${reference.title}》：${reference.excerpt}`)
    .join('\n')
  sections.push(
    `### 判断依据\n\n${advice.evidence}\n\n${
      referenceText || '未匹配到明确章节。建议为通用检查步骤，不是已验证的游戏结论。'
    }`
  )
  const actions = [...personalized, ...advice.actions].slice(0, concise ? 2 : detailed ? 8 : 4)
  sections.push(
    `### 行动清单\n\n${actions.map((item, index) => `${index + 1}. ${item}`).join('\n')}`
  )
  if (/七天|7天|一周/.test(request.question)) {
    sections.push(
      `### 七天行动安排（建议）\n\n1. 第一天：记录当前配置与目标。\n2. 第二天：${actions[0]}\n3. 第三天：${advice.actions[0]}\n4. 第四天：只调整一项配置，对照同一对手测试。\n5. 第五天：核对免费资源和剩余预算。\n6. 第六天：保留有效配置，撤回无收益调整。\n7. 第七天：复盘目标差距，制定下一周期安排。`
    )
  }
  if (detailed)
    sections.push(
      '### 验证与不确定性\n\n- 同一对手、相同条件下重复对照，不把单次胜负当作收益结论。\n- 此处不计算完整伤害、精确充值回报或胜率；缺少数据时不编造数值。\n- 攻略为站内历史资料，境界条件、技能效果及活动价格均需游戏内核实。'
    )
  sections.push(
    '> 本回答由本地规则和站内攻略生成，不会发送数据到外部服务。档案与反馈仅保存在当前浏览器。'
  )
  return {
    content: sections.join('\n\n'),
    references,
    suggestions: references.some(item => item.id === 'beasts')
      ? ['结合角色档案分析我的灵兽配置', '青龙和应龙技能怎么选择？', '按我的预算做七天养成规划']
      : ['比较当前配置和目标配置', '结合角色档案分析属性短板', '按我的预算做七天养成规划'],
  }
}
