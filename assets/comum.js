/* Funções compartilhadas entre a página pública e o painel da coordenação */
const BT = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad = n => String(n).padStart(2, '0');
  const hoje = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const chave = n => String(n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const dataResp = t => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t || ''); return m ? new Date(+m[3], m[2] - 1, +m[1]) : null; };
  const fmtIso = s => { const [y, m, d] = (s || '').split('-'); return d ? d + '/' + m + '/' + y : ''; };
  const MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
  const urlSegura = u => /^https:\/\//.test(u || '') ? u : '';
  const DIAS_RECONFIRMAR = 180;

  const CATEGORIA = {
    'Desempregado': 'disp',
    'Estudando (graduação/cursos)': 'disp',
    'Estudando e trabalhando': 'aberto',
    'Empregado fora da área de TI': 'aberto',
    'Empregado na área de TI': 'empregado'
  };
  const CONFERENCIA = {
    open: ['Open to Work no LinkedIn', 'ok'],
    nosignal: ['Sem selo no LinkedIn', 'warn'],
    off: ['Indisponível no LinkedIn', 'no']
  };
  const ROTULO = {
    disp: ['Disponível', 'ok'], aberto: ['Aberto a propostas', 'warn'],
    empregado: ['Empregado na área', 'neu'], off: ['Não disponível', 'no']
  };

  function categoria(r, conf) {
    const c = conf[chave(r.nome)];
    if (c && c.s === 'off') return 'off';
    return CATEGORIA[r.status] || 'aberto';
  }
  const idadeDias = r => { const d = dataResp(r.ts); return d ? Math.floor((Date.now() - d) / 864e5) : 0; };

  function ficha(r, conf, i, extra = '') {
    const c = categoria(r, conf), ck = conf[chave(r.nome)], d = dataResp(r.ts);
    const st = ROTULO[c], li = urlSegura(r.li), cv = urlSegura(r.cv);
    const chk = ck
      ? `<span class="pill ${CONFERENCIA[ck.s][1]}">${CONFERENCIA[ck.s][0]}</span><span class="meta">conferido em ${esc(fmtIso(ck.d))}</span>`
      : (li ? '<span class="pill neu">Ainda não conferido no LinkedIn</span>' : '<span class="pill neu">Sem perfil no LinkedIn</span>');
    const velho = ['disp', 'aberto'].includes(c) && idadeDias(r) > DIAS_RECONFIRMAR
      ? `<span class="pill warn">Cadastro de ${d ? MESES[d.getMonth()] + '/' + d.getFullYear() : ''}</span>` : '';
    return `<article class="card" style="animation-delay:${Math.min(i, 12) * 25}ms">
<div><h3>${esc(r.nome)}</h3><div class="meta">Técnico em Informática, concluído em ${esc(r.ano)} · ${esc(r.status)}</div></div>
<div class="check"><span class="pill ${st[1]}">${st[0]}</span>${velho}</div>
<div class="tags">${r.areas.map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div>
${r.obs ? `<p class="obs">${esc(r.obs)}</p>${r.obs.length > 150 ? '<button type="button" class="more">Ler mais</button>' : ''}` : ''}
<div class="check">${chk}</div>
<div class="acts">${li ? `<a class="btn li" href="${esc(li)}" target="_blank" rel="noopener">Ver LinkedIn</a>` : ''}${cv ? `<a class="btn" href="${esc(cv)}" target="_blank" rel="noopener">Currículo</a>` : ''}</div>
${extra}</article>`;
  }

  function ligarLerMais(el) {
    el.addEventListener('click', e => {
      const b = e.target.closest('.more'); if (!b) return;
      const p = b.previousElementSibling; p.classList.toggle('open');
      b.textContent = p.classList.contains('open') ? 'Ler menos' : 'Ler mais';
    });
  }

  function preencherAreas(sel, rows) {
    const atual = sel.value;
    const areas = [...new Set(rows.flatMap(r => r.areas))].sort((a, b) => a.localeCompare(b, 'pt'));
    sel.innerHTML = '<option value="">Todas as áreas</option>' + areas.map(a => `<option${a === atual ? ' selected' : ''}>${esc(a)}</option>`).join('');
  }

  return { esc, hoje, chave, dataResp, fmtIso, urlSegura, categoria, idadeDias, ficha, ligarLerMais, preencherAreas, CATEGORIA, DIAS_RECONFIRMAR };
})();
