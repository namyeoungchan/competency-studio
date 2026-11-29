/* moco 워크숍 앱 블록 렌더러 v1
   ui.json(페이지·블록)을 HTML로 바꾼다. 명세 작성 폼의 미리보기와 실제 앱이 같은 파일을 쓴다.
   블록 속성은 모두 텍스트로 이스케이프되고, 링크는 페이지 ID·동작 ID, 이미지는 등록된 asset ID만 받는다. 원본 HTML 블록은 없다. */
(function (root) {
  'use strict';
  /* 블록 정의의 원본은 blocks.schema.json이다. python3 scripts/app_constraints.py가 아래 블록을 다시 쓴다. */
  const SCHEMA = /* schema:start */{"version":"1","spans":["full","two-thirds","half","third"],"tones":["default","surface","primary","dark"],"pads":["s","m","l"],"types":{"nav":{"label":"상단 메뉴","variants":["bar","transparent"],"fields":{"brand":{"type":"text","label":"브랜드 이름","max":40},"sub":{"type":"text","label":"작은 글씨","max":40},"logo":{"type":"asset","label":"로고"}}},"hero":{"label":"히어로","variants":["split","banner","center"],"fields":{"eyebrow":{"type":"text","label":"윗줄 작은 글씨","max":60},"title":{"type":"text","label":"제목","max":60},"subtitle":{"type":"text","label":"부제","max":120},"body":{"type":"textarea","label":"본문","max":600},"image":{"type":"asset","label":"이미지"},"bubbleTitle":{"type":"text","label":"말풍선 제목","max":40},"bubbleText":{"type":"text","label":"말풍선 내용","max":80},"buttons":{"type":"buttons","label":"버튼","maxItems":3}}},"heading":{"label":"구역 제목","variants":["left","center"],"fields":{"title":{"type":"text","label":"제목","max":80},"text":{"type":"textarea","label":"설명","max":600}}},"panel":{"label":"패널","variants":["list","empty"],"fields":{"title":{"type":"text","label":"제목","max":60},"meta":{"type":"text","label":"오른쪽 작은 글씨","max":40},"button":{"type":"text","label":"오른쪽 버튼","max":30},"items":{"type":"items","label":"항목","fields":{"label":{"type":"text","label":"배지","max":30},"title":{"type":"text","label":"제목","max":80},"text":{"type":"text","label":"설명","max":160}},"maxItems":12},"emptyTitle":{"type":"text","label":"빈 상태 제목","max":60},"emptyText":{"type":"textarea","label":"빈 상태 설명","max":600},"emptyButton":{"type":"text","label":"빈 상태 버튼","max":30}}},"cards":{"label":"카드 묶음","variants":["grid","list"],"fields":{"columns":{"type":"select","label":"열 수","options":["1","2","3","4"]},"items":{"type":"items","label":"항목","fields":{"label":{"type":"text","label":"배지","max":30},"title":{"type":"text","label":"제목","max":80},"text":{"type":"text","label":"설명","max":200},"image":{"type":"asset","label":"이미지"},"button":{"type":"text","label":"버튼","max":30}},"maxItems":12}}},"wizard":{"label":"단계 진행 (입력·AI)","variants":["top","side","cards"],"fields":{}},"text":{"label":"글","variants":["plain","surface"],"fields":{"title":{"type":"text","label":"제목","max":80},"body":{"type":"textarea","label":"본문 (빈 줄로 문단 구분)","max":600}}},"image":{"label":"이미지","variants":["contain","cover"],"fields":{"image":{"type":"asset","label":"이미지"},"caption":{"type":"text","label":"설명","max":120}}},"callout":{"label":"안내 상자","variants":["info","success","warn"],"fields":{"title":{"type":"text","label":"제목","max":60},"text":{"type":"textarea","label":"내용","max":600}}},"stats":{"label":"숫자 요약","variants":["plain","surface"],"fields":{"items":{"type":"items","label":"항목","fields":{"value":{"type":"text","label":"값","max":20},"label":{"type":"text","label":"설명","max":40}},"maxItems":6}}},"footer":{"label":"푸터","variants":["plain"],"fields":{"text":{"type":"text","label":"문구","max":160}}}}}/* schema:end */;
  const TYPES = SCHEMA.types, SPANS = SCHEMA.spans, TONES = SCHEMA.tones, PADS = SCHEMA.pads;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ID = /^[a-z][a-z0-9-]{0,39}$/;

  function validate(ui) {
    const errs = [], pages = ui && Array.isArray(ui.pages) ? ui.pages : null;
    if (!pages || !pages.length) return ['화면(pages)이 하나 이상 필요'];
    const pageIds = new Set(pages.map(p => p.id));
    pages.forEach((p, i) => {
      const at = `화면 ${i + 1}`;
      if (!ID.test(p.id || '')) errs.push(`${at}: ID 형식 오류`);
      if (!Array.isArray(p.blocks)) return errs.push(`${at}: blocks가 없음`);
      p.blocks.forEach((b, j) => {
        const bt = `${at} 블록 ${j + 1}`, def = TYPES[b.type];
        if (!def) return errs.push(`${bt}: 알 수 없는 블록 ${String(b.type).slice(0, 20)}`);
        if (b.variant && !def.variants.includes(b.variant)) errs.push(`${bt}: 변형 ${b.variant} 없음`);
        if (b.span && !SPANS.includes(b.span)) errs.push(`${bt}: 너비 ${b.span} 없음`);
        if (b.tone && !TONES.includes(b.tone)) errs.push(`${bt}: 바탕 ${b.tone} 없음`);
        if (b.pad && !PADS.includes(b.pad)) errs.push(`${bt}: 여백 ${b.pad} 없음`);
        if (b.className && !/^[a-z][a-z0-9-]{0,30}( [a-z][a-z0-9-]{0,30}){0,3}$/.test(b.className)) errs.push(`${bt}: 클래스 이름은 영소문자·하이픈`);
        for (const [k, v] of Object.entries(b.props || {})) {
          const f = def.fields[k];
          if (!f) { errs.push(`${bt}: 알 수 없는 속성 ${k}`); continue; }
          if ((f.type === 'text' || f.type === 'textarea') && (typeof v !== 'string' || v.length > f.max)) errs.push(`${bt}: ${f.label}은 ${f.max}자 이하 글자`);
          if (f.type === 'asset' && v && !ID.test(v)) errs.push(`${bt}: ${f.label}은 등록한 이미지 ID`);
          if (f.type === 'select' && !f.options.includes(String(v))) errs.push(`${bt}: ${f.label} 값 오류`);
          if (f.type === 'buttons' || f.type === 'items') {
            if (!Array.isArray(v) || v.length > (f.maxItems || 3)) { errs.push(`${bt}: ${f.label}은 ${f.maxItems || 3}개 이하`); continue; }
            v.forEach((it, n) => {
              if (f.type === 'buttons') {
                if (typeof it.label !== 'string' || it.label.length > 30) errs.push(`${bt}: 버튼 ${n + 1} 문구는 30자 이하`);
                if (it.to && !pageIds.has(it.to)) errs.push(`${bt}: 버튼 ${n + 1}이 없는 화면 ${it.to}로 감`);
                if (it.action && !ID.test(it.action)) errs.push(`${bt}: 버튼 ${n + 1} 동작 ID 형식 오류`);
                if (it.style && !['primary', 'secondary'].includes(it.style)) errs.push(`${bt}: 버튼 ${n + 1} 모양 오류`);
              } else {
                for (const [ik, iv] of Object.entries(it || {})) {
                  const sf = f.fields[ik];
                  if (!sf) errs.push(`${bt}: 항목 ${n + 1}의 알 수 없는 속성 ${ik}`);
                  else if (sf.type === 'asset' ? iv && !ID.test(iv) : typeof iv !== 'string' || iv.length > sf.max) errs.push(`${bt}: 항목 ${n + 1}의 ${sf.label} 값 오류`);
                }
              }
            });
          }
        }
      });
    });
    return errs;
  }

  function render(ui, pageId, ctx) {
    const page = ui.pages.find(p => p.id === pageId) || ui.pages[0];
    return `<div class="ui-page" data-page="${esc(page.id)}">${page.blocks.map(b => block(b, ui, ctx)).join('')}</div>`;
  }
  function img(id, ctx, cls, alt) {
    const a = id && ctx.assets && ctx.assets[id];
    return a ? `<img class="${cls}" src="${esc(a.src)}" alt="${esc(alt ?? a.alt ?? '')}">` : '';
  }
  function buttons(list) {
    return (list || []).map((x, i) => {
      const data = x.to ? ` data-to="${esc(x.to)}"` : x.action ? ` data-action="${esc(x.action)}"` : '';
      return `<button type="button" class="btn${(x.style || (i ? 'secondary' : 'primary')) === 'secondary' ? ' sub' : ''}"${data}>${esc(x.label)}${x.arrow ? ' <span aria-hidden="true">→</span>' : ''}</button>`;
    }).join('');
  }
  function block(b, ui, ctx) {
    const p = b.props || {}, v = b.variant || TYPES[b.type].variants[0];
    const cls = ['ui-block', `ui-${b.type}`, `v-${v}`, `span-${b.span || 'full'}`, `tone-${b.tone || 'default'}`, `pad-${b.pad || 'm'}`, b.className || ''].join(' ').trim();
    const wrap = inner => `<section class="${esc(cls)}"${b.id ? ` id="${esc(b.id)}"` : ''}>${inner}</section>`;
    switch (b.type) {
      case 'nav': return wrap(`<div class="ui-nav-in">${img(p.logo, ctx, 'ui-logo')}<strong class="ui-brand">${esc(p.brand || ctx.name)}</strong>${p.sub ? `<span class="ui-brand-sub">${esc(p.sub)}</span>` : ''}<nav class="ui-links">${ui.pages.filter(x => x.inNav !== false).map(x => `<button type="button" data-to="${esc(x.id)}"${x.id === ctx.page ? ' aria-current="page"' : ''}>${esc(x.title || x.id)}</button>`).join('')}</nav></div>`);
      case 'hero': {
        const a = p.image && ctx.assets && ctx.assets[p.image];
        const bubble = p.bubbleTitle || p.bubbleText ? `<div class="ui-bubble"><strong>${esc(p.bubbleTitle)}</strong><span>${esc(p.bubbleText)}</span></div>` : '';
        const text = `<div class="ui-hero-text">${p.eyebrow ? `<p class="ui-eyebrow">${esc(p.eyebrow)}</p>` : ''}<h1 class="ui-hero-title">${esc(p.title || ctx.name)}</h1>${p.subtitle ? `<p class="ui-hero-sub">${esc(p.subtitle)}</p>` : ''}${p.body ? `<p class="ui-hero-body">${esc(p.body)}</p>` : ''}<div class="ui-actions">${buttons(p.buttons)}</div></div>`;
        if (v === 'banner') return wrap(`<div class="ui-hero-in"${a ? ` style="background-image:url('${esc(a.src)}')"` : ''}>${text}${bubble}</div>`);
        if (v === 'center') return wrap(`<div class="ui-hero-in">${text}${img(p.image, ctx, 'ui-hero-img')}</div>`);
        return wrap(`<div class="ui-hero-in">${text}<div class="ui-hero-media">${img(p.image, ctx, 'ui-hero-img')}${bubble}</div></div>`);
      }
      case 'heading': return wrap(`<h2 class="ui-h">${esc(p.title)}</h2>${p.text ? `<p class="ui-muted">${esc(p.text)}</p>` : ''}`);
      case 'panel': {
        const head = `<div class="ui-panel-head"><h2 class="ui-h">${esc(p.title)}</h2>${p.meta ? `<span class="ui-muted">${esc(p.meta)}</span>` : ''}${p.button ? `<button type="button" class="btn small">${esc(p.button)}</button>` : ''}</div>`;
        const items = (p.items || []).map(it => `<div class="ui-row">${it.label ? `<span class="ui-badge">${esc(it.label)}</span>` : ''}<strong>${esc(it.title)}</strong>${it.text ? `<span class="ui-muted">${esc(it.text)}</span>` : ''}</div>`).join('');
        const empty = `<div class="ui-empty"><strong>${esc(p.emptyTitle || '아직 항목이 없습니다.')}</strong>${p.emptyText ? `<p>${esc(p.emptyText)}</p>` : ''}${p.emptyButton ? `<button type="button" class="btn">${esc(p.emptyButton)}</button>` : ''}</div>`;
        return wrap(`<div class="ui-card">${head}${v === 'empty' || !items ? empty : items}</div>`);
      }
      case 'cards': return wrap(`<div class="ui-cards cols-${esc(p.columns || '3')}">${(p.items || []).map(it => `<article class="ui-card">${img(it.image, ctx, 'ui-card-img')}${it.label ? `<span class="ui-badge">${esc(it.label)}</span>` : ''}<h3>${esc(it.title)}</h3>${it.text ? `<p class="ui-muted">${esc(it.text)}</p>` : ''}${it.button ? `<button type="button" class="btn sub small">${esc(it.button)}</button>` : ''}</article>`).join('')}</div>`);
      case 'wizard': return wrap(`<div class="layout-${esc(v)} ui-wizard" data-wizard>${ctx.wizard ? ctx.wizard(v) : ''}</div>`);
      case 'text': return wrap(`${p.title ? `<h2 class="ui-h">${esc(p.title)}</h2>` : ''}${String(p.body || '').split(/\n\s*\n/).filter(Boolean).map(x => `<p>${esc(x)}</p>`).join('')}`);
      case 'image': return wrap(`<figure>${img(p.image, ctx, 'ui-img')}${p.caption ? `<figcaption class="ui-muted">${esc(p.caption)}</figcaption>` : ''}</figure>`);
      case 'callout': return wrap(`<div class="ui-callout">${p.title ? `<strong>${esc(p.title)}</strong>` : ''}<p>${esc(p.text)}</p></div>`);
      case 'stats': return wrap(`<div class="ui-stats">${(p.items || []).map(it => `<div><strong>${esc(it.value)}</strong><span class="ui-muted">${esc(it.label)}</span></div>`).join('')}</div>`);
      case 'footer': return wrap(`<p class="ui-muted">${esc(p.text)}</p>`);
    }
    return '';
  }
  function defaultUi(name) {
    return { pages: [{ id: 'main', title: '시작', blocks: [
      { type: 'nav', props: { brand: name || '워크숍 앱' } },
      { type: 'wizard', variant: 'top' },
    ] }] };
  }
  root.MocoBlocks = { TYPES, SPANS, TONES, PADS, validate, render, esc, defaultUi };
})(typeof window !== 'undefined' ? window : globalThis);
