<script setup lang="ts">
import { computed } from 'vue'
import { useLibrary } from '../useLibrary'
import { dueSoonLoans, loanStatus, overdue } from '../model'
import LibraryIcon from '../components/LibraryIcon.vue'
import BookCover from '../components/BookCover.vue'
const library = useLibrary()
const { state, stats, today } = library
const colors = [
  '#7b83be',
  '#87a79c',
  '#d2ad78',
  '#aa91af',
  '#8fb6c4',
  '#c99080',
  '#b2b886',
  '#a4a7aa',
]
const recent = computed(() =>
  [...state.value.loans].sort((a, b) => b.borrowedOn.localeCompare(a.borrowedOn)).slice(0, 5)
)
const dueSoon = computed(() => dueSoonLoans(state.value.loans, today.value))
const recommendations = computed(() =>
  state.value.books.filter(book => !book.archived && library.available(book.id) > 0).slice(0, 4)
)
const heroBooks = computed(() => state.value.books.filter(book => !book.archived).slice(0, 3))
const max = computed(() =>
  Math.max(2, ...stats.value.trend.flatMap(day => [day.borrowed, day.returned]))
)
const points = (type: 'borrowed' | 'returned') =>
  stats.value.trend
    .map((day, index) => `${index * 20},${120 - (day[type] / max.value) * 100}`)
    .join(' ')
const donut = computed(() => {
  let position = 0
  return `conic-gradient(${stats.value.categories
    .map((item, index) => {
      const start = position
      position += stats.value.total ? (item.count / stats.value.total) * 100 : 0
      return `${colors[index]} ${start}% ${position}%`
    })
    .join(', ')})`
})
</script>

<template>
  <section>
    <div class="page-heading">
      <div>
        <p class="eyebrow">A LITTLE READING, EVERY DAY</p>
        <h1>
          你好，阅读的守护者
          <span class="greeting-dot">✦</span>
        </h1>
        <p>这里是你的图书馆。今天，也让一本好书被发现。</p>
      </div>
      <RouterLink class="button" to="/loans?new=1">
        <LibraryIcon name="exchange" />
        办理借阅
      </RouterLink>
    </div>
    <div class="welcome-banner">
      <div class="welcome-copy">
        <span class="hero-pill">
          <LibraryIcon name="spark" />
          让管理更轻，让阅读更近
        </span>
        <h2>
          让知识流动，
          <br />
          让阅读发生。
        </h2>
        <p>
          从整理书架到发现下一本好书，
          <br />
          知阅和你一起，照看每一份好奇心。
        </p>
        <RouterLink to="/assistant" class="button primary">
          和 AI 一起找书
          <LibraryIcon name="arrow" />
        </RouterLink>
        <small>本地智能演示 · 未连接大模型</small>
      </div>
      <div class="hero-books" aria-hidden="true">
        <span class="orbit orbit-one"></span>
        <span class="orbit orbit-two"></span>
        <div
          v-for="(book, index) in heroBooks"
          :key="book.id"
          :class="`hero-book hero-book-${index}`"
        >
          <BookCover :book="book" />
        </div>
        <span class="hero-annotation">
          BETWEEN THE PAGES,
          <br />
          A WORLD AWAITS.
        </span>
      </div>
    </div>
    <div class="stats-grid">
      <article
        v-for="item in [
          {
            label: '馆藏总册数',
            value: stats.total,
            unit: '册',
            icon: 'book',
            note: `${stats.titles} 种图书，等待被翻开`,
            tone: 'violet',
          },
          {
            label: '当前可借',
            value: stats.available,
            unit: '册',
            icon: 'check',
            note: '好书在架，即刻可借',
            tone: 'green',
          },
          {
            label: '正在借阅',
            value: stats.active,
            unit: '笔',
            icon: 'exchange',
            note: `${stats.readers} 位启用读者`,
            tone: 'blue',
          },
          {
            label: '逾期待归还',
            value: stats.overdue,
            unit: '笔',
            icon: 'clock',
            note: stats.overdue ? '记得提醒读者及时归还' : '所有借阅均在期限内',
            tone: 'orange',
          },
        ]"
        :key="item.label"
        class="panel stat-card"
      >
        <div>
          <span>{{ item.label }}</span>
          <span class="stat-icon" :class="item.tone"><LibraryIcon :name="item.icon" /></span>
        </div>
        <strong>
          {{ item.value }}
          <small>{{ item.unit }}</small>
        </strong>
        <p>{{ item.note }}</p>
      </article>
    </div>
    <div class="dashboard-charts">
      <section class="panel trend-panel">
        <header class="panel-heading">
          <div>
            <h2>借阅趋势</h2>
            <p>每一次借阅，都是新的开始</p>
          </div>
          <span class="subtle-chip">近 30 天</span>
        </header>
        <div class="chart-legend">
          <span>
            <i style="background: #747db3"></i>
            借出 {{ stats.trend.reduce((sum, day) => sum + day.borrowed, 0) }} 笔
          </span>
          <span>
            <i style="background: #8eafa0"></i>
            归还 {{ stats.trend.reduce((sum, day) => sum + day.returned, 0) }} 笔
          </span>
        </div>
        <div class="line-chart">
          <div class="chart-y">
            <span>{{ max }}</span>
            <span>{{ max / 2 }}</span>
            <span>0</span>
          </div>
          <svg
            viewBox="0 0 580 130"
            role="img"
            aria-label="近 30 天借还趋势；下方可展开逐日数值"
            preserveAspectRatio="none"
          >
            <path
              d="M0 20H580 M0 70H580 M0 120H580"
              stroke="#eeedea"
              stroke-width="1"
              stroke-dasharray="4 4"
            />
            <polygon
              :points="`0,120 ${points('borrowed')} 580,120`"
              fill="#747db3"
              opacity="0.08"
            />
            <polyline
              :points="points('borrowed')"
              fill="none"
              stroke="#747db3"
              stroke-width="2.5"
              stroke-linejoin="round"
            />
            <polyline
              :points="points('returned')"
              fill="none"
              stroke="#8eafa0"
              stroke-width="2.5"
              stroke-linejoin="round"
            />
          </svg>
        </div>
        <div class="chart-x">
          <span>{{ stats.trend[0].day.slice(5) }}</span>
          <span>{{ stats.trend[14].day.slice(5) }}</span>
          <span>{{ today.slice(5) }}</span>
        </div>
        <details class="chart-data">
          <summary>查看每日数据</summary>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>日期</th>
                  <th>借出</th>
                  <th>归还</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="day in stats.trend" :key="day.day">
                  <td>{{ day.day }}</td>
                  <td>{{ day.borrowed }}</td>
                  <td>{{ day.returned }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </section>
      <section class="panel category-panel">
        <header class="panel-heading">
          <div>
            <h2>馆藏分布</h2>
            <p>多一点不同，多一个世界</p>
          </div>
          <LibraryIcon name="book" />
        </header>
        <div class="category-chart">
          <div class="donut" :style="{ background: stats.total ? donut : '#eeedea' }">
            <span>
              <strong>{{ stats.titles }}</strong>
              <small>种有效图书</small>
            </span>
          </div>
          <div class="category-legend">
            <div v-for="(item, index) in stats.categories" :key="item.category">
              <span>
                <i :style="{ background: colors[index] }"></i>
                {{ item.category }}
              </span>
              <strong>
                {{ item.count }}
                <small>册</small>
              </strong>
            </div>
          </div>
        </div>
      </section>
    </div>
    <div class="dashboard-bottom">
      <section class="panel recent-panel">
        <header class="panel-heading">
          <div>
            <h2>最近借阅</h2>
            <p>书与读者的相遇记录</p>
          </div>
          <RouterLink to="/loans" class="text-button">全部记录 →</RouterLink>
        </header>
        <div v-if="recent.length" class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>图书名称</th>
                <th>借阅人</th>
                <th>应还日期</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="loan in recent" :key="loan.id">
                <td>
                  <RouterLink
                    class="title-button"
                    :to="{ path: '/catalog', query: { book: loan.bookId } }"
                  >
                    {{ state.books.find(book => book.id === loan.bookId)?.title }}
                  </RouterLink>
                </td>
                <td>{{ state.readers.find(reader => reader.id === loan.readerId)?.name }}</td>
                <td>{{ loan.dueOn }}</td>
                <td>
                  <span
                    class="badge"
                    :class="loan.returnedOn ? 'neutral' : overdue(loan, today) ? 'red' : 'green'"
                  >
                    {{ loanStatus(loan, today) }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="empty-state">还没有借阅记录，去办理第一笔借阅吧。</p>
      </section>
      <aside class="reading-note">
        <span class="eyebrow">LIBRARY NOTES</span>
        <LibraryIcon name="book" />
        <h2>
          书架之外，
          <br />
          还有更大的世界。
        </h2>
        <p>
          不必急着读完一本书，
          <br />
          重要的是，开始翻开它。
        </p>
        <div v-if="stats.overdue" class="overdue-note">
          <LibraryIcon name="alert" />
          <span>有 {{ stats.overdue }} 笔逾期借阅需要关注</span>
        </div>
        <span class="eyebrow">7 日内到期 · {{ dueSoon.length }} 笔</span>
        <template v-if="dueSoon.length">
          <p v-for="loan in dueSoon.slice(0, 3)" :key="loan.id">
            {{ loan.dueOn }} · {{ state.books.find(book => book.id === loan.bookId)?.title }} ·
            {{ state.readers.find(reader => reader.id === loan.readerId)?.name }}
          </p>
          <RouterLink to="/loans?status=due-soon" class="text-button">
            查看 7 日内到期记录 →
          </RouterLink>
        </template>
        <p v-else>未来 7 日内暂无待到期借阅。</p>
        <RouterLink
          :to="stats.overdue ? '/loans?status=overdue' : '/catalog?new=1'"
          class="text-button"
        >
          {{ stats.overdue ? '查看逾期记录' : '为书架添一本新书' }} →
        </RouterLink>
      </aside>
    </div>
    <section class="recommendations">
      <header class="panel-heading">
        <div>
          <h2>下一本，读什么？</h2>
          <p>从当前可借馆藏出发，发现一点新鲜</p>
        </div>
        <RouterLink to="/catalog" class="text-button">浏览全部图书 →</RouterLink>
      </header>
      <div class="recommendation-grid">
        <RouterLink
          v-for="book in recommendations"
          :key="book.id"
          :to="{ path: '/catalog', query: { book: book.id } }"
          class="panel recommended-book"
        >
          <BookCover :book="book" small />
          <div>
            <span class="category-label">{{ book.category }}</span>
            <h3>{{ book.title }}</h3>
            <p>{{ book.author }}</p>
            <span class="available-text">● 可借 {{ library.available(book.id) }} 册</span>
          </div>
        </RouterLink>
      </div>
      <p v-if="!recommendations.length" class="panel empty-state">
        暂无可借馆藏，录入或归还图书后会显示在这里。
      </p>
    </section>
  </section>
</template>
