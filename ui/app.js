function mount(data, initial, api) {
  const $ = sel => document.querySelector(sel)
  const esc = value => String(value).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const pct = v => Number.isFinite(v) ? Number((v * 100).toFixed(1)) + '%' : '—'
  const names = data.files
  const file = id => names[id].split('/').pop()
  const label = id => `<bdi>${esc(file(id))}</bdi>`
  const full = id => `<bdi title="${esc(names[id])}">${esc(names[id])}</bdi>`
  const dual = id => `${fileIcon(names[id])}<span class="filepath"><bdi>${esc(file(id))}</bdi>
    <small>${esc(names[id].includes('/') ? names[id].slice(0, names[id].lastIndexOf('/')) : '根目录')}</small></span>`
  const empty = (title, hint, action = '') => `<div class="empty">${icon('link', 27)}
    <strong>${title}</strong><span>${hint}</span>${action}</div>`
  const meter = value => `<span class="meter"><i style="width:${value * 100}%"></i></span>`
  const button = (action, text, css = 'btn', id = '') =>
    `<button class="${css}" data-act="${action}" data-id="${id}">${text}</button>`
  const pill = (text, color = '') => `<span class="pill ${color}">${text}</span>`
  const select = (id, glyph, title, choices, current) =>
    `<label class="select">${icon(glyph, 16)}<select id="${id}" aria-label="${title}">${choices.map(([v, t]) =>
      `<option value="${v}"${v === current ? ' selected' : ''}>${t}</option>`).join('')}</select>${icon('down', 14)}</label>`
  const selected = new Set(initial.selected || [])
  const checked = new Set()
  const unknown = initial.unknown || []
  let center = [...selected][0], peer, days = 0, support = initial.minSupport || 3
  let page = initial.backtest ? 'chart' : initial.explicit ? 'review' : 'map'
  let term = '', alphabetical = false, fileLimit = 100, tableLimit = 20, reviewLimit = 30
  let index, edges, checklist, replayStats, timer

  function rebuild() {
    index = api.indexHistory(data, api.windowed(data.commits, days), support)
    if (!index.counts[center]) center = index.active.find(id => index.degree[id]) ?? index.active[0]
    replayStats = undefined
    updateCenter(center, peer)
    updateList()
  }
  function updateCenter(id, target) {
    center = id
    edges = index.rank(center)
    peer = edges.find(e => e.target === target)?.target ?? edges[0]?.target
    tableLimit = 20
  }
  function updateList() {
    checklist = api.review(index, selected)
    reviewLimit = 30
  }
  function toast(message) {
    clearTimeout(timer)
    $('#toast').textContent = message
    $('#toast').hidden = false
    timer = setTimeout(() => { $('#toast').hidden = true }, 2600)
  }

  function header() {
    const tabs = [['map', '关联地图'], ['review', '评审清单'], ['chart', '历史回测']]
    $('#tabs').innerHTML = tabs.map(([id, t]) =>
      `<button data-act="tab" data-id="${id}" ${page === id ? 'aria-current="page"' : ''}>
        ${icon(id)}${t}${id === 'review' && selected.size ? pill(selected.size) : ''}</button>`).join('')
    const titles = { map: '文件关联地图', review: '评审清单', chart: '历史回测' }
    const stats = [[index.commits.length, '次有效提交'], [index.active.length, '个文件'], [index.links, '组关联']]
    const options = [...new Set([1, 2, 3, 5, 8, 10, 15, 20, support, initial.minSupport || 3])].sort((a,b) => a - b)
    $('#titleBar').innerHTML = `<div class="page-heading"><h1>${titles[page]}</h1>
      <div class="scope">${stats.map(([v, t]) => `<span><b>${v.toLocaleString('zh-CN')}</b> ${t}</span>`).join('')}</div></div>
      <div class="filters">
        ${select('days', 'calendar', '历史时间范围', [[0, '全部历史'], [30, '最近 30 天'], [90, '最近 90 天'], [180, '最近 180 天']], days)}
        ${select('support', 'tune', '最少共同修改次数', options.map(n => [n, `同改 ≥ ${n} 次`]), support)}
      </div>`
    const warnings = []
    if (data.shallow) warnings.push('此仓库是浅克隆，分析仅覆盖本地可见的历史。')
    if (data.warned) warnings.push('Git 返回了警告，部分文件的改名记录可能不完整。')
    if (data.stats.limited) warnings.push(`仅扫描主线最近 ${data.limit} 次提交。`)
    $('#warnings').innerHTML = warnings.length ? `<p class="notice">${warnings.join(' ')}</p>` : ''
    const dates = index.commits.map(r => r.day).sort()
    $('#foot').innerHTML = `<span>${icon('shield', 15)} 离线报告 · ${data.demo ? '模拟数据' : 'HEAD ' + esc(data.head)}</span>
      <span>${dates.length ? dates[0] + ' 至 ' + dates.at(-1) + ' · UTC' : '无有效历史'} · 全局排除 ${data.stats.wide} 次大批量提交</span>`
  }
  function addButton(id, small = false) {
    const has = selected.has(id)
    return button('toggle', icon(has ? 'check' : 'plus', 15) + (has ? '已加入' : '加入评审'),
      'btn ' + (has ? 'added' : small ? 'small' : 'primary'), id)
  }
  function explorer() {
    return `<aside class="explorer">
      <div class="explorer-top">
        <div class="row"><h2>文件列表</h2>${button('sort', (alphabetical ? '按名称' : '按修改次数') + icon('sort', 14), 'link muted')}</div>
        <label class="search">${icon('search', 16)}<input type="search" aria-label="搜索文件或路径" autocomplete="off"
          spellcheck="false" id="search" value="${esc(term)}" placeholder="搜索文件或路径"><kbd>/</kbd></label>
      </div>
      <div class="files" id="files"></div>
    </aside>`
  }
  function renderFiles() {
    const q = term.trim().toLowerCase()
    const matches = index.active.filter(id => names[id].toLowerCase().includes(q))
    if (alphabetical) matches.sort((a,b) => a - b)
    $('#files').innerHTML = matches.slice(0, fileLimit).map(id =>
      `<button class="file-row${id === center ? ' current' : ''}" data-act="center" data-id="${id}"
        title="${esc(names[id])} · ${index.counts[id]} 次修改" aria-pressed="${id === center}">
        ${dual(id)}<span class="n">${selected.has(id) ? icon('check', 13) : ''}${index.counts[id]}</span>
      </button>`).join('') +
      (matches.length > fileLimit ? button('moreFiles', '显示更多文件', 'more') : '') +
      (!matches.length ? empty('没找到文件', '试试搜索上级目录或其他关键词。', button('clear', '清除搜索', 'link')) : '')
  }

  function mapPanel() {
    const pos = Math.max(0, edges.findIndex(e => e.target === peer))
    const group = Math.floor(pos / 6)
    const visible = edges.slice(group * 6, group * 6 + 6)
    return `<section class="graph">
      <div class="graph-heading">
        <div><span class="eyebrow">当前文件 · ${index.counts[center]} 次修改</span><h2>${full(center)}</h2></div>
        ${addButton(center)}
      </div>
      ${edges.length ? diagram(center, visible, peer, names, { esc, pct }) :
        empty('还没有符合条件的关联', '调低同改次数，或选择另一个文件。', support > 1 ? button('relax', '查看同改至少 1 次的文件') : '')}
      <div class="graph-foot"><span><i class="legend"></i> 连线数字为同改占比</span>
        ${edges.length > 6 ? `<div class="pagination">
          <button data-act="group" data-id="-1" aria-label="上一组关联" ${group === 0 ? 'disabled' : ''}>${icon('left', 14)}</button>
          ${group + 1} / ${Math.ceil(edges.length / 6)}
          <button data-act="group" data-id="1" aria-label="下一组关联" ${(group + 1) * 6 >= edges.length ? 'disabled' : ''}>${icon('right', 14)}</button></div>` : ''}
      </div>
    </section>`
  }

  function evidenceRows(rows) {
    return rows.map(r => `<button class="commit" data-act="commit" data-id="${esc(r.id)}">
      ${icon('commit', 15)}<code>${esc(r.id.slice(0, 8))}</code><time>${esc(r.day)}</time>${icon('right', 13)}</button>`).join('')
  }
  function side() {
    const edge = edges.find(e => e.target === peer)
    if (!edge) return `<aside class="detail">${empty('暂无证据', '选择有关联的文件查看记录。')}</aside>`
    return `<aside class="detail">
      <div class="row"><h2>关联详情</h2>${button('refocus', '以此为中心' + icon('arrow', 14), 'link', peer)}</div>
      <div class="detail-file" title="${esc(names[peer])}">${dual(peer)}</div>
      <div class="detail-rate"><small>同改占比</small><div class="row">
        <strong>${pct(edge.rate)}</strong><span>${edge.shared} / ${index.counts[center]} 次</span></div>
        ${meter(edge.rate)}
        <p>修改 ${label(center)} 的 ${index.counts[center]} 次提交中，${edge.shared} 次也改了 ${label(peer)}。</p>
      </div>
      <div class="compare">
        <div><small>平时出现占比</small><b>${pct(edge.baseline)}</b></div>
        <div><small>相对倍数</small><b>${edge.lift.toFixed(2)}×</b></div>
      </div>
      <div class="row"><h3>最近同改记录</h3>${button('all', '全部 ' + edge.shared + ' 次' + icon('right', 13), 'link')}</div>
      <div class="evidence">${evidenceRows(index.evidence(center, peer, 4))}</div>
    </aside>`
  }

  function ranking() {
    if (!edges.length) return ''
    return `<section class="panel ranking"><div class="row panel-title"><h2>关联文件 ${pill(edges.length)}</h2>
      ${button('about', '按关联评分排序' + icon('info', 15), 'link muted')}</div>
      <div class="overflow"><table><thead><tr><th>文件路径</th><th>同改次数</th><th>同改占比</th>
        <th>平时出现占比</th><th>相对倍数</th><th>评分</th><th><span class="sr">操作</span></th></tr></thead>
        <tbody>${edges.slice(0,tableLimit).map(e => `<tr class="${e.target === peer ? 'focused' : ''}">
          <td>${button('locate', fileIcon(names[e.target]) + full(e.target), 'path-link', e.target)}</td>
          <td>${e.shared}</td><td><div class="bar-cell">${meter(e.rate)} ${pct(e.rate)}</div></td>
          <td>${pct(e.baseline)}</td><td>${e.lift.toFixed(2)}×</td><td>${e.score.toFixed(3)}</td>
          <td>${addButton(e.target, true)}</td></tr>`).join('')}</tbody>
      </table></div>${tableLimit < edges.length ? button('moreTable', '查看更多关联', 'more') : ''}
    </section>`
  }

  function reviewPage() {
    const done = checklist.filter(e => checked.has(e.target)).length
    const notes = unknown.map(p => `<li>${esc(p)}</li>`).join('') +
      [...selected].filter(id => !index.counts[id]).map(id => `<li>${full(id)}</li>`).join('')
    return `<div class="review-grid">
      <section class="panel sources">
        <div class="row"><h2>本次改动 ${pill(selected.size)}</h2>${button('toMap', icon('plus',14) + '选文件', 'link')}</div>
        <p>从地图加入本次计划改动的文件，右侧会排除这些文件，列出值得顺手核对的地方。</p>
        ${[...selected].map(id => `<div class="source"><button class="path-link" data-act="refocus" data-id="${id}">${dual(id)}</button>
          <button class="square" aria-label="移除 ${esc(names[id])}" data-act="toggle" data-id="${id}">${icon('close',15)}</button></div>`).join('')}
        ${notes ? `<div class="notice">当前范围内无历史，未用于推荐<ul>${notes}</ul></div>` : ''}
        ${!selected.size && center !== undefined ? button('toggle', icon('plus',16) + '加入 ' + label(center), 'btn primary', center) : ''}
      </section>
      <section class="panel tasks">
        <div class="row"><h2>建议核对 ${pill(done + ' / ' + checklist.length)}</h2>
          <div class="actions">${button('copy', icon('copy',15) + '复制清单')}
          ${button('download', icon('download',15) + '导出 Markdown', 'btn primary')}</div></div>
        <p>勾选表示已核对。调整改动文件、筛选条件或刷新页面会清空勾选，可先导出清单。</p>
        ${checklist.length ? meter(done / checklist.length) :
          empty('暂无建议', selected.size ? '没有其他文件满足当前条件，可调低同改次数。' : '先把计划改动的文件加入评审。', button('toMap', '返回关联地图'))}
        ${checklist.slice(0, reviewLimit).map(e => `<div class="task">
          <input type="checkbox" data-check="${e.target}" aria-label="核对 ${esc(names[e.target])}" ${checked.has(e.target) ? 'checked' : ''}>
          <div><div class="task-name">${fileIcon(names[e.target])}${full(e.target)}</div>
          <small>与 ${label(e.source)} 同改 ${e.shared} / ${index.counts[e.source]} 次 · ${pct(e.rate)}
          ${e.via.length > 1 ? ' · 共关联 ' + e.via.length + ' 个改动文件' : ''}</small></div>
          ${button('why', '看依据' + icon('right', 14), 'link', e.target)}</div>`).join('')}
        ${reviewLimit < checklist.length ? button('moreReview', '查看更多建议', 'more') : ''}
      </section>
    </div>`
  }

  function chartPage() {
    if (replayStats === undefined) replayStats = api.replay(data, index.commits, support)
    const r = replayStats
    if (!r) return `<div class="panel">${empty('至少需要 10 次有效提交', '试试扩大时间范围，或在历史更长的仓库生成报告。')}</div>`
    const stat = (t, n, d, alt = '') => `<div class="result ${alt}">
      <div class="row"><strong>${t}</strong><span>${n} / ${d} <b>${pct(n / d)}</b></span></div>
      ${meter(d ? n/d : 0)}</div>`
    const occurrences = new Map()
    names.forEach((_,i) => occurrences.set(file(i), (occurrences.get(file(i)) || 0) + 1))
    const tags = ids => ids.map(i => `<code title="${esc(names[i])}">${occurrences.get(file(i)) > 1 ? full(i) : label(i)}</code>`).join('') || '无推荐'
    return `<div class="evaluation">
      <section class="panel">
        <div class="row"><h2>前三项命中率</h2>${pill(data.demo ? '模拟回测' : '历史回放')}</div>
        <p>按主线顺序，用前 ${r.train} 次有效提交建立关联，冻结结果，再拿剩下 ${r.test} 次验证。</p>
        ${stat('仅用同改记录', r.hits, r.prompts)}
        ${stat('对照组 · 最常改的文件', r.baselineHits, r.prompts, 'base')}
        ${stat('实验组 · 用高频文件补齐', r.filledHits, r.prompts, 'filled')}
        <p>${r.prompts ? '每次多文件提交，依次只展示其中一个文件。前三条建议中出现任一同次修改的其他文件，就算一次命中。对照组同样排除已展示文件。' : '验证集中没有多文件提交，无法比较命中率。'}</p>
      </section>
      <section class="panel">
        <h2>还需要看哪些代价？</h2>
        ${stat('能给出建议的提问', r.covered, r.prompts)}
        ${stat('单文件提交也给了建议', r.singleHints, r.singles, 'warn')}
        <p>${r.cold} 次提问涉及训练阶段没见过的文件，仍计入分母。只有同改证据能进入评审清单。</p>
        <p>实验组保留同改建议，不足三项时用高频文件去重补齐。
          ${r.prompts ? `平均每次多文件提问的建议量从 ${(r.suggested/r.prompts).toFixed(2)} 条变为 ${(r.filledSuggested/r.prompts).toFixed(2)} 条。` : ''}
          ${r.singles ? `单文件提交中有 ${r.filledSingleHints} / ${r.singles} 次也会收到提示。` : ''}更多提示可能增加评审负担。</p>
      </section>
    </div>
    <section class="panel ranking"><div class="panel-title"><h2>回放样例</h2></div>
      ${r.examples.length ? `<div class="overflow"><table><thead><tr><th>提交</th><th>展示文件</th><th>推荐前三项</th><th>实际同改</th><th>结果</th></tr></thead>
        <tbody>${r.examples.map(ex => `<tr><td><code>${esc(ex.id.slice(0,8))}</code></td><td>${tags([ex.source])}</td>
          <td>${tags(ex.guess)}</td><td>${tags(ex.actual)}</td><td>${ex.hit ? pill('命中', 'ok') : pill('未命中', 'dim')}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <p class="note">样例展示仅用同改记录的结果。${data.demo ? '本页使用虚构的笔记应用历史，不能代表真实仓库表现。' : ''} 文件身份按报告生成时的 HEAD 归并，只回放仍留存的文件。每条提交可产生多次相关提问。此处只衡量历史同改，不能证明避免了缺陷。</p>
    </section>`
  }

  function modal(title, body) {
    const dlg = $('#dialog')
    dlg.innerHTML = `<div class="row dialog-head"><h2 id="dialogTitle">${title}</h2>
      <button data-act="close" class="square" aria-label="关闭">${icon('close',18)}</button></div><div class="dialog-body">${body}</div>`
    if (!dlg.open) dlg.showModal()
    dlg.scrollTop = 0
  }
  function about() {
    const s = data.stats
    modal('如何理解这份报告', `<h3>观察范围</h3>
      <p>${data.demo ? 'paper-notes 是虚构的笔记应用。所有提交、路径和哈希均为模拟。' : '只观察本地 HEAD 的第一父提交历史。'}
      每次合并与第一父提交比较一次。时间窗口按有效提交中最新的 UTC 日期向前计算，包含当天。</p>
      <dl>${[['主线扫描',s.scanned],['纳入统计',s.accepted],['无父提交',s.initial],
        ['空提交',s.empty],['超过 ' + data.maxFiles + ' 个文件',s.wide],
        ['删除、旧身份或排除后无可用文件',s.inactive],['识别到的改名',s.renames],['合并提交',s.merges]]
        .map(([k,v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      <h3>读懂一条连线</h3>
      <p>以 A 为中心、B 为邻居。同改占比 = 同时修改 A 和 B 的次数 ÷ 修改 A 的次数。平时出现占比 = 修改 B 的次数 ÷ 当前范围内有效提交数。相对倍数是这两个比例的比值。切换中心后，占比可能变化。</p>
      <h3>为什么有时占比高却排在后面？</h3>
      <p>设 A、B 各修改 a、b 次，同改 c 次。先过滤同改次数不足的关联，再按 <code>c / √(a × b) × c / (c + 2)</code> 排序。前半项降低高频文件的影响，后半项给重复出现的证据更高权重。常数 2 是可调整的经验值。分数不是未来改动的概率。</p>
      <h3>适用边界</h3>
      <p>历史同改可用于提示测试、文档或相关实现。提交习惯、批量改动与改名检测都会影响结果。评审清单不会修改仓库。导出的报告可能包含私有文件名和提交标识，分享前请确认范围。</p>`)
  }
  function showCommits(count) {
    const all = index.evidence(center, peer, count + 1)
    modal('共同修改记录', `<p>${full(center)} 和 ${full(peer)}</p>
      ${evidenceRows(all.slice(0, count))}
      ${all.length > count ? button('moreEvidence', '再显示 50 条', 'more', count + 50) : ''}`)
  }
  function markdown() {
    const inline = s => {
      const text = String(s).replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, c =>
        '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
      const ticks = '`'.repeat(1 + Math.max(0, ...(text.match(/`+/g) || []).map(x => x.length)))
      return ticks + ' ' + text + ' ' + ticks
    }
    const lines = ['# Commit Atlas · 评审清单', '', inline(data.name) + ' · ' + (data.demo ? '模拟数据' : inline(data.head)),
      '', `范围为${days ? '最近 ' + days + ' 天' : '全部可见历史'}，共 ${index.commits.length} 次有效提交，同改至少 ${support} 次。`,
      '', '## 本次改动', '', ...[...selected].map(i => '- ' + inline(names[i]) + (index.counts[i] ? '' : '（当前范围无记录）')),
      ...unknown.map(p => '- ' + inline(p) + '（无可用历史）'), '', '## 建议核对', '']
    for (const e of checklist) {
      lines.push(`- [${checked.has(e.target) ? 'x' : ' '}] ${inline(names[e.target])} 与 ${inline(names[e.source])} 同改 ${e.shared} / ${index.counts[e.source]} 次（${pct(e.rate)}），最近证据 ${inline(index.evidence(e.source, e.target, 1)[0].id)}`)
    }
    if (!checklist.length) lines.push('暂无符合条件的关联。')
    lines.push('', '历史共现仅供评审时参考。', '')
    return lines.join('\n')
  }
  async function copyList() {
    try {
      await navigator.clipboard.writeText(markdown())
      toast('已复制 Markdown 清单')
    } catch {
      modal('手动复制清单', '<p>当前浏览器未允许剪贴板写入。可以复制下方内容，或直接导出文件。</p><textarea aria-label="清单内容" readonly></textarea>')
      $('#dialog textarea').value = markdown()
      $('#dialog textarea').select()
    }
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([markdown()], { type: 'text/markdown;charset=utf-8' }))
    a.download = 'commit-atlas-review.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  }

  function render() {
    const listTop = $('#files')?.scrollTop || 0
    const listLeft = $('#files')?.scrollLeft || 0
    const tableLeft = $('.ranking .overflow')?.scrollLeft || 0
    header()
    if (page === 'map') {
      if (center === undefined) {
        $('#view').innerHTML = `<section class="panel">${empty('没有可分析的文件', '尝试增加扫描条数、调整排除条件，或查看包含更多提交的仓库。', button('about','查看统计口径'))}</section>`
      } else {
        $('#view').innerHTML = `<div class="workbench">${explorer()}${mapPanel()}${side()}</div>${ranking()}`
        renderFiles()
        $('#files').scrollTop = listTop
        $('#files').scrollLeft = listLeft
        if ($('.ranking .overflow')) $('.ranking .overflow').scrollLeft = tableLeft
      }
    } else {
      $('#view').innerHTML = page === 'review' ? reviewPage() : chartPage()
    }
  }
  function openPage(next) {
    page = next
    render()
    window.scrollTo(0, 0)
  }
  function centerOn(id, target) {
    if (index.counts[id]) {
      updateCenter(id, target)
      term = ''
      const order = alphabetical ? [...index.active].sort((a, b) => a-b) : index.active
      fileLimit = Math.max(100, order.indexOf(id) + 1)
      openPage('map')
      $('.files .current')?.scrollIntoView({ block: 'nearest' })
    } else toast('当前时间范围内没有该文件的记录。')
  }
  document.addEventListener('input', evt => {
    if (evt.target.id !== 'search') return
    term = evt.target.value
    fileLimit = 100
    renderFiles()
    $('#files').scrollTop = 0
    $('#files').scrollLeft = 0
  })
  document.addEventListener('change', evt => {
    const el = evt.target
    if (el.dataset.check !== undefined) {
      const id = Number(el.dataset.check)
      if (el.checked) checked.add(id)
      else checked.delete(id)
      render()
      $(`[data-check="${id}"]`)?.focus({ preventScroll: true })
    } else if (el.id === 'days' || el.id === 'support') {
      if (el.id === 'days') days = Number(el.value)
      else support = Number(el.value)
      checked.clear()
      rebuild()
      render()
      $('#' + el.id)?.focus({ preventScroll: true })
    }
  })
  document.addEventListener('click', evt => {
    const el = evt.target.closest('[data-act]')
    if (!el) return
    const key = el.dataset.id, id = Number(key), op = el.dataset.act
    const keyboard = evt.detail === 0
    switch (op) {
      case 'tab': openPage(key); break
      case 'toMap': openPage('map'); break
      case 'about': return about()
      case 'close': return $('#dialog').close()
      case 'center':
        updateCenter(id)
        render()
        if (window.innerWidth < 761) $('.graph').scrollIntoView({ block: 'start' })
        break
      case 'refocus': centerOn(id); break
      case 'peer': peer = id; render(); break
      case 'locate':
        peer = id
        render()
        $('.detail').scrollIntoView({ block: 'nearest' })
        break
      case 'group': {
        const i = edges.findIndex(e => e.target === peer)
        peer = edges[(Math.floor(i / 6) + id) * 6].target
        render()
        break
      }
      case 'sort': alphabetical = !alphabetical; render(); $('#files').scrollTop = 0; break
      case 'clear': term = ''; render(); $('#search').focus(); break
      case 'toggle': {
        if (selected.has(id)) { selected.delete(id); toast('已从本次改动中移除') }
        else { selected.add(id); toast('已加入评审清单') }
        checked.clear()
        updateList()
        render()
        break
      }
      case 'relax': support = 1; checked.clear(); rebuild(); render(); break
      case 'why': centerOn(checklist.find(e => e.target === id).source, id); break
      case 'all': return showCommits(50)
      case 'moreEvidence': return showCommits(id)
      case 'commit': {
        const row = index.commits.find(r => r.id === key)
        modal('提交中的文件', `<p><code>${esc(row.id)}</code> · ${esc(row.day)} · ${row.files.length} 个可见文件</p>
          ${row.files.map(i => `<div class="commit-file">${fileIcon(names[i])}${full(i)}</div>`).join('')}
          <p>只列出纳入统计且仍然留存的文件，按当前路径显示。</p>${button('all', '返回共同修改记录')}`)
        break
      }
      case 'moreTable': tableLimit += 40; render(); break
      case 'moreReview': reviewLimit += 50; render(); break
      case 'moreFiles': fileLimit += 100; renderFiles(); break
      case 'copy': return copyList()
      case 'download': return download()
    }
    if (keyboard) {
      const next = Array.from(document.querySelectorAll('[data-act]')).find(b =>
        b.dataset.act === op && b.dataset.id === key)
      next?.focus({ preventScroll: true })
    }
  })
  document.addEventListener('keydown', evt => {
    if ($('#dialog').open || evt.metaKey || evt.altKey || evt.ctrlKey) return
    if (evt.key === '/' && $('#search') && evt.target !== $('#search')) {
      evt.preventDefault()
      $('#search').focus()
    } else if (evt.key === 'Enter' && evt.target === $('#search')) {
      $('#files .file-row')?.click()
    }
  })
  document.title = 'Commit Atlas · ' + data.name
  $('#repo').innerHTML = icon('repo', 16) + `<bdi>${esc(data.name)}</bdi>` + (data.demo ? pill('模拟数据') : '')
  $('#help').innerHTML = icon('info') + '分析口径'
  rebuild()
  render()
}
