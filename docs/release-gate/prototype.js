(() => {
  'use strict';
  const KEY = 'release-gate-prototype-v1';
  const pages = { overview:'发布总览', checklist:'验收清单', risks:'阻断与豁免', activity:'操作记录' };
  const tasks = [
    { id:'T01', title:'接口契约', owner:'周宁', group:'服务端', critical:true, dependency:[], state:'pass', evidence:'契约差异已由服务端确认。' },
    { id:'T02', title:'支付幂等验证', owner:'程言', group:'服务端', critical:true, dependency:['T01'], state:'doing', evidence:'' },
    { id:'T03', title:'安卓弱网回归', owner:'高然', group:'客户端', critical:true, dependency:['T02'], state:'todo', evidence:'' },
    { id:'T04', title:'iOS 结算验收', owner:'姜宁', group:'客户端', critical:false, dependency:['T01'], state:'pass', evidence:'设备验收清单通过。' },
    { id:'T05', title:'监控告警确认', owner:'林夏', group:'运维', critical:false, dependency:[], state:'pass', evidence:'告警接收人已确认。' },
    { id:'T06', title:'回滚预案演练', owner:'林夏', group:'运维', critical:true, dependency:[], state:'todo', evidence:'' }
  ];
  const risks = [
    { id:'R01', title:'安卓弱网回执重复', owner:'高然', severity:'block', state:'open', reason:'' },
    { id:'R02', title:'旧版本埋点延迟', owner:'林夏', severity:'watch', state:'open', reason:'' }
  ];
  const seed = () => ({
    version:1, status:'review', tasks:structuredClone(tasks), risks:structuredClone(risks),
    audit:[{time:'2026-11-25T09:10:00+08:00',role:'执行者',target:'T01',action:'通过接口契约验收',detail:'契约差异已确认。'},
      {time:'2026-11-25T08:45:00+08:00',role:'执行者',target:'RLS-241',action:'建立发布批次',detail:'移动端结算改版 v2.14.0'}]
  });
  const states = { todo:'未开始', doing:'进行中', pass:'已通过', review:'待验收', released:'已发布',
    rolledback:'已回滚', open:'待处置', pending:'豁免待审', waived:'已豁免', resolved:'已解决' };
  const screen = document.getElementById('screen');
  const dialog = document.getElementById('dialog');
  const toast = document.getElementById('toast');
  let state = seed();
  let role = '执行者';
  let badStorage = false;
  let filters = { search:'', taskState:'', auditor:'', action:'' };
  let toastId;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const attr = escape;
  const date = value => new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'}).format(new Date(value));
  const getTask = (id, model = state) => model.tasks.find(task => task.id === id);
  const getRisk = (id, model = state) => model.risks.find(risk => risk.id === id);
  const isOpen = risk => risk.state === 'open' || risk.state === 'pending';
  const valid = data => data?.version === 1 && ['review','released','rolledback'].includes(data.status)
    && Array.isArray(data.tasks) && data.tasks.length === tasks.length
    && tasks.every(original => data.tasks.filter(entry => entry?.id === original.id).length === 1)
    && data.tasks.every(entry => {
      const original = tasks.find(item => item.id === entry?.id);
      return original && typeof entry.evidence === 'string' && ['todo','doing','pass'].includes(entry.state)
        && entry.title === original.title && entry.owner === original.owner && entry.group === original.group
        && entry.critical === original.critical && Array.isArray(entry.dependency)
        && entry.dependency.join(',') === original.dependency.join(',');
    })
    && Array.isArray(data.risks) && data.risks.length === risks.length
    && risks.every(original => data.risks.filter(entry => entry?.id === original.id).length === 1)
    && data.risks.every(entry => {
      const original = risks.find(item => item.id === entry?.id);
      return original && typeof entry.reason === 'string' && ['open','pending','resolved','waived'].includes(entry.state)
        && entry.title === original.title && entry.owner === original.owner && entry.severity === original.severity;
    })
    && Array.isArray(data.audit) && data.audit.every(entry => entry &&
      ['time','role','target','action','detail'].every(key => typeof entry[key] === 'string')
        && Number.isFinite(Date.parse(entry.time)));
  try {
    const saved = localStorage.getItem(KEY);
    if (saved != null) {
      const parsed = JSON.parse(saved);
      if (!valid(parsed)) throw new Error('invalid');
      state = parsed;
    }
  } catch { badStorage = true; }
  const locked = () => state.status !== 'review' || badStorage;
  const badge = (key, label = states[key]) => '<span class="badge ' +
    (['pass','released','waived','resolved'].includes(key) ? 'ok' : ['open','pending','review'].includes(key) ? 'wait' : key === 'doing' ? 'active' : '') +
    '">' + escape(label) + '</span>';
  const button = (title, action, id = '', primary = false) => '<button type="button" class="button' +
    (primary ? ' primary' : '') + '" data-action="' + action + '" data-id="' + attr(id) + '">' + escape(title) + '</button>';
  const nav = (link, text) => '<a href="#/' + link + '">' + text + '</a>';
  const meter = (title, count, hint) => '<article class="metric"><span>' + title + '</span><strong>' +
    count + '</strong><small>' + hint + '</small></article>';
  function blockers() {
    return [
      ...state.tasks.filter(task => task.critical && (task.state !== 'pass' || !task.evidence.trim())).map(task => task.title + '待通过'),
      ...state.risks.filter(risk => risk.severity === 'block' && isOpen(risk)).map(risk =>
        risk.title + (risk.state === 'pending' ? '豁免待审' : '未处理')),
    ];
  }
  function flash(message) {
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastId);
    toastId = setTimeout(() => { toast.hidden = true; }, 2600);
  }
  function apply(next, target, action, detail) {
    if (badStorage) throw new Error('请先重置原型，再保存更改。');
    next.audit.unshift({time:new Date().toISOString(), role, target, action, detail});
    try { localStorage.setItem(KEY, JSON.stringify(next)); }
    catch { throw new Error('保存失败。请检查浏览器存储后重试，已有记录已保留。'); }
    state = next;
    draw();
  }
  function taskRow(task, actions) {
    const describes = task.group + ' / ' + task.owner + (task.critical ? ' / 必验' : '') +
      (task.dependency.length ? ' / 前置 ' + task.dependency.join('、') : '');
    return '<div class="row"><div class="row-main"><span class="item-id">' + task.id + '</span><div><strong>' +
      escape(task.title) + '</strong><p>' + escape(describes) + '</p></div></div><div class="row-end">' +
      badge(task.state) + (actions ? button('查看', 'task', task.id) : '') + '</div></div>';
  }
  function riskRow(risk) {
    const info = (risk.severity === 'block' ? '阻断' : '观察') + ' / ' + risk.owner;
    return '<div class="row"><div class="row-main"><span class="item-id">' + risk.id + '</span><div><strong>' +
      escape(risk.title) + '</strong><p>' + escape(info) + (risk.reason ? ' / ' + escape(risk.reason) : '') +
      '</p></div></div><div class="row-end">' + badge(risk.state) + button('处理', 'risk', risk.id) + '</div></div>';
  }
  function pageHead(title, detail) { return '<div class="heading"><h1>' + title + '</h1><p>' + detail + '</p></div>'; }
  function panel(title, action, body) {
    return '<section class="panel"><div class="panel-head"><h2>' + title + '</h2>' + action + '</div>' + body + '</section>';
  }
  function overview() {
    const passed = state.tasks.filter(task => task.state === 'pass').length;
    const critical = state.tasks.filter(task => task.critical && task.state === 'pass').length;
    const hard = state.risks.filter(risk => risk.severity === 'block' && isOpen(risk)).length;
    const waiting = state.risks.filter(risk => risk.state === 'pending').length;
    const why = blockers();
    const connect = (label, cls) => '<div class="track-item ' + cls + '"><i></i><span>' + label + '</span></div>';
    const releaseAction = badStorage || state.status === 'rolledback' ? '' : state.status === 'released'
      ? button('申请回滚', 'rollback') : button('检查放行条件', 'release', '', true);
    const ready = state.status === 'released' ? '该批次已发布' : state.status === 'rolledback' ? '该批次已回滚'
      : why.length ? '仍有 ' + why.length + ' 项需要处理' : '放行条件已满足';
    return '<section class="hero"><div>' + badge(state.status) + '<h1>移动端结算改版</h1>' +
      '<p>RLS-241 / v2.14.0　负责人 林夏<br>11 月 27 日 20:00–21:30（北京时间）</p><div class="hero-action">' +
      releaseAction + '<a class="button" href="#/checklist">查看验收清单</a></div></div>' +
      '<div class="gate-visual"><strong>' + ready + '</strong><p>关键项通过且阻断清零后，由审批者确认发布。</p>' +
      '<div class="track">' + connect('接口契约',getTask('T01').state === 'pass' ? 'ok' : 'wait') + connect('关键验收',critical === 4 ? 'ok' : 'wait') +
      connect('风险清零',hard ? 'wait' : 'ok') + connect('发布',state.status === 'released' ? 'ok' : '') + '</div></div></section>' +
      '<section class="summary" aria-label="验收进度">' + meter('已通过',passed + ' / ' + state.tasks.length,'本批次验收项') +
      meter('关键项',critical + ' / 4','关键项需填写证据') + meter('阻断风险',hard,'待审豁免 ' + waiting + ' 项') + '</section>' +
      '<div class="columns">' + panel('接下来的验收',nav('checklist','查看全部'),state.tasks.filter(task => task.state !== 'pass').map(task => taskRow(task,true)).join('') ||
      '<div class="empty">验收项已全部通过。</div>') + '<section class="panel right-card"><h2>放行检查</h2>' +
      (state.status === 'review' && why.length ? why.map(text => '<div class="reason">' + escape(text) + '</div>').join('')
        : '<p>' + ready + '。可以查看操作记录核对处理过程。</p>') + '</section></div>';
  }
  function checklist() {
    const f = filters.search.toLowerCase();
    const rows = state.tasks.filter(task => (!filters.taskState || task.state === filters.taskState) &&
      (!f || (task.id + ' ' + task.title + ' ' + task.owner + ' ' + task.group).toLowerCase().includes(f)));
    const filter = '<div class="toolbar"><input type="search" id="search" autocomplete="off" aria-label="搜索验收项" placeholder="搜索名称、负责人…" value="' + attr(filters.search) +
      '"><select id="task-filter" aria-label="筛选状态"><option value="">全部状态</option>' + ['todo','doing','pass'].map(key =>
      '<option value="' + key + '"' + (key === filters.taskState ? ' selected' : '') + '>' + states[key] + '</option>').join('') + '</select>' + button('导出清单','export') + '</div>';
    return pageHead('验收清单','关键项通过前需补齐证据。存在前置项时，按依赖顺序验收。') +
      panel('验收项 ' + rows.length + ' / ' + state.tasks.length,filter,'<div id="task-rows">' +
      (rows.map(row => taskRow(row,true)).join('') || '<div class="empty">没有匹配项。可清空搜索或更换状态。</div>') + '</div>');
  }
  function riskView() {
    return pageHead('阻断与豁免','阻断项必须解决或由审批者核准豁免，待审期间仍阻止发布。') +
      panel('风险处理','',state.risks.map(riskRow).join(''));
  }
  function auditView() {
    const events = state.audit.filter(row => (!filters.auditor || row.role === filters.auditor) && (!filters.action || row.action === filters.action));
    const select = '<div class="toolbar"><select id="audit-filter" aria-label="筛选操作角色"><option value="">全部角色</option>' +
      ['执行者','审批者'].map(role => '<option' + (role === filters.auditor ? ' selected' : '') + '>' + role + '</option>').join('') + '</select><select id="audit-action" aria-label="筛选操作类型"><option value="">全部动作</option>' +
      [...new Set(state.audit.map(row => row.action))].map(action => '<option' + (action === filters.action ? ' selected' : '') + '>' + escape(action) + '</option>').join('') + '</select></div>';
    return pageHead('操作记录','查看本批次的验收、风险处置、发布及回滚记录。') +
      panel('操作记录 ' + events.length + ' 条',select,events.map(row => '<div class="row"><div class="row-main"><span class="item-id">' +
      escape(row.target) + '</span><div><strong>' + escape(row.action) + '</strong><p>' + escape(row.role) +
      ' / ' + escape(row.detail) + '</p></div></div><span class="timestamp">' + escape(date(row.time)) + '</span></div>').join('') ||
      '<div class="empty">没有这个角色的操作。</div>');
  }
  function draw() {
    const requested = location.hash.slice(1).replace(/^\//,'');
    const page = Object.hasOwn(pages,requested) ? requested : 'overview';
    document.getElementById('view-name').textContent = pages[page];
    for (const link of document.querySelectorAll('nav a')) {
      if (link.hash === '#/' + page) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
    }
    const content = {overview,checklist,risks:riskView,activity:auditView}[page]();
    screen.innerHTML = (badStorage ? '<div class="notice">发现无法读取的历史记录。当前展示演示数据。' +
        button('重置原型','reset') + '</div>' : '') + content;
  }
  function modal(title, description, form, onSubmit, label = '确认') {
    dialog.innerHTML = '<form><h2>' + escape(title) + '</h2><p>' + escape(description) + '</p>' +
      (form ? '<div class="fields">' + form + '</div>' : '') + '<div class="error" role="alert"></div><div class="modal-actions">' +
      '<button class="button" type="button" data-action="dismiss">' + (onSubmit ? '取消' : '关闭') + '</button>' +
      (onSubmit ? '<button class="button primary" type="submit">' + escape(label) + '</button>' : '') + '</div></form>';
    dialog.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      try {
        if (onSubmit) onSubmit(new FormData(event.currentTarget));
        dialog.close();
      } catch(error) { dialog.querySelector('.error').textContent = error.message; }
    });
    dialog.showModal();
  }
  const textarea = (name, label, value = '') => '<label class="field">' + label + '<textarea name="' + name + '">' + escape(value) + '</textarea></label>';
  function openTask(id) {
    const t = getTask(id);
    if (!t) return;
    if (locked() || role !== '执行者') {
      modal(t.title, (t.evidence || '尚未填写证据。') + ' 当前状态为' + states[t.state] + '。');
      return;
    }
    const selection = '<label class="field">验收状态 <select name="state">' + ['todo','doing','pass'].map(key =>
      '<option value="' + key + '"' + (t.state === key ? ' selected' : '') + '>' + states[key] + '</option>').join('') + '</select></label>';
    const prereq = t.dependency.map(key => getTask(key)?.title).join('、');
    modal(t.title, prereq ? '前置验收为' + prereq + '。' : '保存状态和验收证据。',selection + textarea('evidence','验收证据',t.evidence),values => {
      const next = structuredClone(state);
      const task = getTask(id,next);
      const status = values.get('state');
      const evidence = String(values.get('evidence') || '').trim();
      if (status === 'pass' && task.dependency.some(key => getTask(key,next)?.state !== 'pass')) throw new Error('前置验收尚未通过。');
      if (status === 'pass' && task.critical && !evidence) throw new Error('关键项通过前请填写证据。');
      if (status !== 'pass' && task.state === 'pass' && next.tasks.some(x => x.dependency.includes(id) && x.state === 'pass'))
        throw new Error('仍有已通过的依赖项。请先撤回下游验收。');
      Object.assign(task,{state:status,evidence});
      apply(next,id,'更新验收状态',t.title + ' / ' + states[status]);
      flash('验收已保存');
    },'保存验收');
  }
  function openRisk(id) {
    const risk = getRisk(id);
    if (!risk) return;
    const actions = !locked() && role === '执行者' && risk.state === 'open'
      ? [['resolved','解决风险'],...(risk.severity === 'block' ? [['pending','申请豁免']] : [])]
      : !locked() && role === '审批者' && risk.state === 'pending' ? [['waived','批准豁免'],['open','退回处理']] : [];
    if (!actions.length) {
      modal(risk.title, (risk.reason || '暂无处置说明。') + ' 当前状态为' + states[risk.state] + '。');
      return;
    }
    const control = '<label class="field">处理方式<select name="state">' + actions.map(([value,label]) =>
      '<option value="' + value + '">' + label + '</option>').join('') + '</select></label>' + textarea('explain','处理说明');
    modal(risk.title,risk.reason ? '前次说明：' + risk.reason : '处置说明会保留在操作记录中。',control,values => {
      const text = String(values.get('explain') || '').trim();
      if (!text) throw new Error('请填写处理说明。');
      const next = structuredClone(state);
      const status = values.get('state');
      const item = getRisk(id,next);
      Object.assign(item,{state:status,reason:text});
      apply(next,id,actions.find(x => x[0] === status)[1], text);
      flash('风险处理已保存');
    },'保存处理');
  }
  function release() {
    const reasons = blockers();
    if (reasons.length) { modal('暂不能放行',reasons.join('；') + '。'); return; }
    if (role !== '审批者') { modal('等待审批者', '切换到审批者角色后确认发布。'); return; }
    modal('确认发布 v2.14.0','发布后验收和风险记录将冻结。','',() => {
      const next = structuredClone(state);
      next.status = 'released';
      apply(next,'RLS-241','确认发布','移动端结算改版 v2.14.0');
      flash('发布已确认');
    },'确认发布');
  }
  function rollback() {
    if (role !== '审批者') { modal('等待审批者','请由审批者填写回滚原因。'); return; }
    modal('回滚 v2.14.0','回滚将结束当前批次，并保留全部操作记录。',textarea('reason','回滚原因'),values => {
      const reason = String(values.get('reason') || '').trim();
      if (!reason) throw new Error('请填写回滚原因。');
      const next = structuredClone(state);
      next.status = 'rolledback';
      apply(next,'RLS-241','确认回滚',reason);
      flash('批次已回滚');
    },'确认回滚');
  }
  function download() {
    const quote = input => {
      let value = String(input ?? '');
      if (/^[=+@-]/.test(value)) value = "'" + value;
      return '"' + value.replaceAll('"','""') + '"';
    };
    const rows = [['编号','事项','分组','负责人','关键项','状态','前置','验收证据'],
      ...state.tasks.map(t => [t.id,t.title,t.group,t.owner,t.critical ? '是' : '否',states[t.state],t.dependency.join('/'),t.evidence])];
    const file = new Blob(['\ufeff' + rows.map(row => row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const href = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = href;
    link.download = 'RLS-241-验收清单.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(href),500);
    flash('已导出验收清单');
  }
  document.addEventListener('click', event => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const {action,id} = target.dataset;
    if (action === 'dismiss') dialog.close();
    if (action === 'task') openTask(id);
    if (action === 'risk') openRisk(id);
    if (action === 'release' && !locked()) release();
    if (action === 'rollback' && state.status === 'released' && !badStorage) rollback();
    if (action === 'export') download();
    if (action === 'reset') modal('重置原型','将恢复演示数据。当前原型记录会被清除。','',() => {
      try { localStorage.removeItem(KEY); } catch { throw new Error('无法清除浏览器存储。'); }
      state = seed(); badStorage = false; filters = { search:'', taskState:'', auditor:'', action:'' }; draw();
    },'恢复演示数据');
  });
  document.addEventListener('change', event => {
    if (event.target.id === 'role-select') { role = event.target.value; draw(); }
    if (event.target.id === 'task-filter') { filters.taskState = event.target.value; draw(); }
    if (event.target.id === 'audit-filter') { filters.auditor = event.target.value; draw(); }
    if (event.target.id === 'audit-action') { filters.action = event.target.value; draw(); }
  });
  document.addEventListener('input', event => {
    if (event.target.id !== 'search') return;
    filters.search = event.target.value;
    const needle = filters.search.toLowerCase();
    const rows = state.tasks.filter(task => (!filters.taskState || task.state === filters.taskState) &&
      (!needle || (task.id + ' ' + task.title + ' ' + task.owner + ' ' + task.group).toLowerCase().includes(needle)));
    document.getElementById('task-rows').innerHTML = rows.map(row => taskRow(row,true)).join('') ||
      '<div class="empty">没有匹配项。可清空搜索或更换状态。</div>';
    screen.querySelector('.panel-head h2').textContent = '验收项 ' + rows.length + ' / ' + state.tasks.length;
  });
  addEventListener('hashchange',draw);
  draw();
})();
