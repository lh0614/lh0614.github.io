import { available, statistics } from './model'
import { categories, type Category, type LibraryState, type Recommendation } from './types'

const synonyms: Record<string, string[]> = {
  编程: ['编程', '写代码', '程序开发', 'coding', '程序设计'],
  人工智能: ['人工智能', '机器学习', 'ai'],
  科幻: ['科幻', '科学幻想', 'science fiction'],
  心理: ['心理', '情绪', '心理学'],
  历史: ['历史', '史学'],
  设计: ['设计', 'design'],
  经济: ['经济', '经济学'],
  旅行: ['旅行', '旅游'],
  自然: ['自然', '生态'],
  科普: ['科普', '科学入门'],
}
const categoryWords: Record<Category, string[]> = {
  文学小说: ['文学', '小说', '童话', '科幻'],
  科技编程: ['编程', '算法', '人工智能', 'python', '软件'],
  历史人文: ['历史', '社会学', '人文'],
  经济管理: ['经济', '管理', '创业', '商业'],
  艺术设计: ['设计', '艺术', '绘画', '排版'],
  心理成长: ['心理', '认知', '成长', '思维'],
  自然科学: ['物理', '科普', '科学', '宇宙'],
  生活旅行: ['旅行', '生活', '散文'],
}
export function suggestCategory(text: string): { category: Category; reason: string } | null {
  const normalized = text.toLowerCase()
  const scored = categories
    .map(category => ({
      category,
      hits: categoryWords[category].filter(word => normalized.includes(word)),
    }))
    .filter(item => item.hits.length)
    .sort((a, b) => b.hits.length - a.hits.length)
  return scored[0]
    ? {
        category: scored[0].category,
        reason: `输入中包含「${scored[0].hits.join('、')}」；仅供分类参考，请核对后采纳。`,
      }
    : null
}
export function answerQuestion(
  state: LibraryState,
  input: string,
  today?: string
): { content: string; sources: Recommendation[] } {
  const query = input.trim().toLowerCase()
  const scope =
    '本地规则仅支持书名、作者、分类、主题关键词与可借筛选；不支持评分、价格、年龄、出版时间或复杂排除条件。'
  if (
    /(评分|价格|便宜|最新|最贵|岁|适龄|不要|排除|除了|出版|豆瓣|畅销|前十|排名|天气|联网)/.test(
      query
    )
  ) {
    return { content: `这个条件暂不支持。${scope} 请换成具体的主题或书名。`, sources: [] }
  }
  if (/(概况|统计|多少|逾期|借阅情况|库存总)/.test(query)) {
    const stats = statistics(state, today)
    return {
      content: `当前有效馆藏 ${stats.titles} 种、${stats.total} 册，可借 ${stats.available} 册；未归还 ${stats.active} 笔，其中逾期 ${stats.overdue} 笔。启用读者 ${stats.readers} 位。以上来自当前本地数据，不包含归档馆藏。`,
      sources: [],
    }
  }
  const availableOnly = /(可借|能借|借得到|有库存)/.test(query)
  const selectedCategories = categories.filter(category => query.includes(category))
  const aliasWords = Object.entries(synonyms).filter(([, aliases]) =>
    aliases.some(alias => (alias === 'ai' ? /\bai\b/i.test(query) : query.includes(alias)))
  )
  const tokens = new Set<string>(aliasWords.map(([word]) => word))
  for (const book of state.books.filter(book => !book.archived)) {
    for (const word of [book.title, book.author, ...book.tags]) {
      if (word.length >= 2 && query.includes(word.toLowerCase())) tokens.add(word.toLowerCase())
    }
  }
  // 短语剥离后仍保留未知条件时明确说明，不把“推荐火星种植”当成通用推荐。
  let residual = query
  for (const word of [
    ...tokens,
    ...selectedCategories,
    ...aliasWords.flatMap(([, aliases]) => aliases),
  ].sort((a, b) => b.length - a.length))
    residual = residual.split(word).join('')
  residual = residual.replace(
    /我想要|我想看|我喜欢|我想|有没有|推荐|找一找|帮我|请问|请|几本|一些|一本|现在|可以|可借|能借|借得到|有库存|有关|关于|适合|入门|书籍|图书|看看|阅读|想读|书|的|吗|呢|给我|找|和|与|类|一下|读|看|[\s，。！？、,!?《》“”「」：:]/g,
    ''
  )
  const generic = !tokens.size && !selectedCategories.length && !residual && !!query
  if (residual && !tokens.size && !selectedCategories.length)
    return {
      content: `没有识别到匹配的馆藏主题。${scope} 试试“推荐可借的科幻书”或输入完整书名。`,
      sources: [],
    }
  const results = state.books
    .filter(
      book =>
        !book.archived &&
        (!availableOnly || available(state, book.id) > 0) &&
        (!selectedCategories.length || selectedCategories.includes(book.category))
    )
    .map(book => {
      const metadata = `${book.title} ${book.author} ${book.category} ${book.tags.join(' ')} ${
        book.summary
      }`.toLowerCase()
      const hits = [...tokens].filter(word => metadata.includes(word))
      const score = hits.reduce(
        (sum, word) =>
          sum +
          (book.title.toLowerCase().includes(word)
            ? 5
            : book.tags.some(tag => tag.toLowerCase().includes(word))
            ? 3
            : 1),
        0
      )
      return { book, hits, score }
    })
    .filter(item => generic || selectedCategories.length > 0 || item.score > 0)
    .sort(
      (a, b) => b.score - a.score || a.book.id.localeCompare(b.book.id, 'en', { numeric: true })
    )
    .slice(0, 6)
  if (!results.length)
    return {
      content:
        '当前有效馆藏中没有匹配结果。可以去掉“可借”条件、换一个主题，或先在图书管理中录入相关图书。',
      sources: [],
    }
  return {
    content: `为你找到 ${results.length} 本${
      availableOnly ? '当前可借的' : ''
    }馆藏图书，按元数据匹配度排序。${
      residual ? `部分表达「${residual.slice(0, 60)}」未识别，未作为筛选条件。` : ''
    }推荐不是评分或质量排名；卡片可查看当前库存与详情。`,
    sources: results.map(({ book, hits }) => ({
      bookId: book.id,
      reason: hits.length
        ? `元数据匹配「${hits.join('、')}」`
        : `馆藏分类：${book.category}；作为阅读探索推荐`,
    })),
  }
}
