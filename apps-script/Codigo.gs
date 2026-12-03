/* Banco de Talentos · sincronização automática da planilha com o site
   Cole este arquivo no Apps Script da planilha de respostas (Extensões › Apps Script).
   A cada resposta nova do formulário, regera dados/egressos.json no GitHub.
   Uma vez por dia, pede por e-mail que os egressos confirmem se ainda procuram oportunidade.
   A conversão das linhas segue a mesma regra do painel (coordenacao/index.html, função converter).
   Funções terminadas em _ são internas: o Apps Script não deixa a página de resposta chamá-las. */
const ARQ = 'dados/egressos.json';
const FUSO = 'America/Porto_Velho';
const DIAS_EMAIL = 90, DIAS_RESPOSTA = 30;
const ABA_CONTROLE = 'Reconfirmação';
const COLS = ['chave', 'nome', 'email', 'token', 'enviado', 'respondido', 'resposta'];
const TITULOS = ['Chave', 'Nome', 'E-mail', 'Token', 'E-mail enviado em', 'Respondido em', 'Situação'];
const REMETENTE = 'Coordenação de Informática · IFRO Ariquemes';

/* Rode uma vez, pelo editor, para criar os acionadores */
function instalar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('aoEnviarFormulario').forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger('sincronizar').timeBased().everyHours(1).create(); /* pega edições e exclusões feitas à mão na planilha */
  ScriptApp.newTrigger('reconfirmar').timeBased().everyDays(1).atHour(8).inTimezone(FUSO).create();
  abaControle_();
  Logger.log(sincronizar());
}

function aoEnviarFormulario() { sincronizar(); }

function sincronizar() {
  const trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    const { egressos } = lerPlanilha_();
    return publicar_(D => { D.egressos = egressos; }, 'Atualiza Banco de Talentos pela planilha (' + egressos.length + ' egressos)')
      ? 'Publicado: ' + egressos.length + ' egressos.' : 'Nada mudou; site já está atualizado.';
  } finally { trava.releaseLock(); }
}

/* Lê o JSON publicado, aplica a alteração e grava de volta se algo mudou */
function publicar_(alterar, mensagem) {
  for (let tentativa = 1; ; tentativa++) {
    const atual = github_('get');
    const D = JSON.parse(Utilities.newBlob(Utilities.base64Decode(atual.content.replace(/\n/g, ''))).getDataAsString('UTF-8'));
    D.conferencias = D.conferencias || {};
    const antes = JSON.stringify(D);
    alterar(D);
    if (JSON.stringify(D) === antes) return false;
    D.atualizadoEm = hoje();
    try {
      github_('put', { message: mensagem, content: Utilities.base64Encode(JSON.stringify(D, null, 1), Utilities.Charset.UTF_8), sha: atual.sha });
      return true;
    } catch (e) {
      /* 409: o arquivo mudou no GitHub entre a leitura e a gravação (ex.: painel publicou); tenta de novo */
      if (!/GitHub 409/.test(e.message) || tentativa >= 3) throw e;
      Utilities.sleep(2000);
    }
  }
}

function lerPlanilha_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const aba = ss.getSheets().find(s => s.getFormUrl()) || ss.getSheets()[0];
  const linhas = aba.getDataRange().getDisplayValues();
  const H = linhas[0] || [], col = re => H.findIndex(h => re.test(h));
  const C = { ts: col(/Carimbo/i), email: col(/e-mail/i), nome: col(/Nome completo/i), ano: col(/Ano de conclus/i), li: col(/LinkedIn/i), areas: col(/rea de interesse/i), status: col(/Status/i), cv: col(/Curr/i), obs: col(/Observa/i) };
  if (C.nome < 0 || C.status < 0) throw new Error('Não encontrei as colunas "Nome completo" e "Status profissional atual" na aba ' + aba.getName());
  const limpa = s => String(s || '').replace(/\s+/g, ' ').trim();
  const vistos = new Map(), emails = new Map();
  for (const c of linhas.slice(1)) {
    const nome = limpa(c[C.nome]); if (!nome) continue;
    let li = limpa(c[C.li]);
    if (/linkedin\.com/i.test(li)) { li = li.split('?')[0]; if (!/^https?:/i.test(li)) li = 'https://' + li; li = li.replace(/^http:/i, 'https:'); } else li = '';
    const cv = limpa(c[C.cv]);
    const r = { ts: limpa(c[C.ts]), nome, ano: limpa(c[C.ano]), li, areas: limpa(c[C.areas]).split(',').map(s => s.trim()).filter(Boolean), status: limpa(c[C.status]), cv: /^https:\/\//.test(cv) ? cv : '', obs: limpa(c[C.obs]) };
    const k = chave(nome), ant = vistos.get(k);
    if (!ant || (dataResp(r.ts) || 0) >= (dataResp(ant.ts) || 0)) { /* fica a resposta mais recente de cada egresso */
      vistos.set(k, r);
      if (C.email >= 0 && /@/.test(c[C.email])) emails.set(k, limpa(c[C.email]));
    }
  }
  return { egressos: [...vistos.values()], emails };
}

/* ---------- Reconfirmação por e-mail ---------- */

/* Roda todo dia: manda e-mail a quem está há DIAS_EMAIL sem confirmar e tira do site quem não respondeu em DIAS_RESPOSTA */
function reconfirmar() {
  const url = PropertiesService.getScriptProperties().getProperty('WEBAPP_URL');
  if (!url) throw new Error('Defina WEBAPP_URL em Configurações do projeto › Propriedades do script');
  const trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    const { egressos, emails } = lerPlanilha_();
    const ctl = lerControle_(), hj = hoje(), mudancas = {}, falhas = [];
    let enviados = 0;
    for (const r of egressos) {
      const k = chave(r.nome), c = ctl.get(k) || { chave: k, token: '', enviado: '', respondido: '', resposta: '' };
      c.nome = r.nome; c.email = emails.get(k) || '';
      ctl.set(k, c);
      const cad = isoResp(r.ts);
      if (['saiu', 'expirou'].includes(c.resposta)) {
        if (cad <= c.respondido) continue;
        /* preencheu o formulário de novo depois de sair: volta ao ciclo */
        c.resposta = c.enviado = c.respondido = ''; mudancas[k] = null;
      }
      if (r.status === 'Empregado na área de TI') continue; /* já não aparece na página pública */
      const base = [cad, c.resposta === 'confirmou' ? c.respondido : ''].sort().pop(); /* última vez que disse que procura */
      if (c.enviado && c.enviado > base) {
        if (dias(c.enviado) >= DIAS_RESPOSTA) { c.resposta = 'expirou'; c.respondido = hj; mudancas[k] = { s: 'expirou', d: hj }; }
      } else if (c.email && dias(base) >= DIAS_EMAIL) {
        const token = Utilities.getUuid();
        try { enviarEmail_(c, url, token); c.token = token; c.enviado = hj; enviados++; }
        catch (e) { falhas.push(c.nome + ': ' + e.message); }
      }
    }
    salvarControle_(ctl);
    publicar_(D => {
      for (const [k, v] of Object.entries(mudancas)) {
        if (v) D.conferencias[k] = v;
        else if (D.conferencias[k] && ['saiu', 'expirou'].includes(D.conferencias[k].s)) delete D.conferencias[k];
      }
    }, 'Atualiza reconfirmações do Banco de Talentos');
    if (falhas.length) throw new Error('E-mails que não saíram: ' + falhas.join('; '));
    return enviados + ' e-mails enviados, ' + Object.values(mudancas).filter(Boolean).length + ' saíram do site por falta de resposta.';
  } finally { trava.releaseLock(); }
}

/* Rode pelo editor para receber no seu e-mail um exemplo da mensagem (os botões não alteram nada) */
function testarEmail() {
  const url = PropertiesService.getScriptProperties().getProperty('WEBAPP_URL');
  if (!url) throw new Error('Defina WEBAPP_URL em Configurações do projeto › Propriedades do script');
  enviarEmail_({ nome: 'Egresso de Teste', email: Session.getEffectiveUser().getEmail() }, url, 'teste');
}

function enviarEmail_(c, url, token) {
  const nome = c.nome.split(' ')[0], link = r => url + '?t=' + encodeURIComponent(token) + '&r=' + r;
  const botao = (href, txt, cor) => `<a href="${href}" style="display:inline-block;padding:10px 16px;margin:4px 8px 4px 0;border-radius:6px;background:${cor};color:#fff;text-decoration:none;font-weight:bold">${txt}</a>`;
  MailApp.sendEmail({
    to: c.email, name: REMETENTE,
    subject: 'Banco de Talentos IFRO: você ainda procura oportunidade?',
    htmlBody: `<p>Olá, ${esc(nome)}!</p>
<p>Seu perfil está no Banco de Talentos dos egressos de TI do IFRO Campus Ariquemes, a página que mostra às empresas quem procura oportunidade na área.</p>
<p>Para manter a lista atualizada, conte para a gente se você ainda procura emprego:</p>
<p>${botao(link('sim'), 'Ainda procuro oportunidade', '#1f7a4d')}${botao(link('nao'), 'Já estou empregado(a) / quero sair', '#6b6b6b')}</p>
<p>Se não houver resposta em ${DIAS_RESPOSTA} dias, seu perfil sai da página. Para voltar depois, basta preencher o formulário do Banco de Talentos de novo.</p>
<p>${REMETENTE}</p>`,
    body: `Olá, ${nome}!\n\nSeu perfil está no Banco de Talentos dos egressos de TI do IFRO Campus Ariquemes. Você ainda procura oportunidade?\n\nSim: ${link('sim')}\nJá estou empregado(a) / quero sair: ${link('nao')}\n\nSe não houver resposta em ${DIAS_RESPOSTA} dias, seu perfil sai da página.\n\n${REMETENTE}`
  });
}

/* Página aberta pelos botões do e-mail. A resposta só é gravada ao tocar no botão da página,
   para que antivírus e leitores de e-mail que abrem links sozinhos não respondam pelo egresso. */
function doGet(e) {
  const t = String(e.parameter.t || ''), r = e.parameter.r === 'nao' ? 'nao' : 'sim';
  const c = !/^[\w-]+$/.test(t) ? null : t === 'teste' ? { nome: 'Egresso de Teste' } : [...lerControle_().values()].find(x => x.token === t);
  const corpo = !c
    ? '<h1>Link inválido</h1><p>Este link não vale mais. Se você recebeu um e-mail mais novo do Banco de Talentos, use o link dele.</p>'
    : `<h1>Olá, ${esc(c.nome.split(' ')[0])}!</h1>
<p>${r === 'sim' ? 'Toque no botão para confirmar que você ainda procura oportunidade. Seu perfil continua na página do Banco de Talentos.' : 'Toque no botão para confirmar que você não procura mais oportunidade. Seu perfil sai da página do Banco de Talentos.'}</p>
<button id="b">${r === 'sim' ? 'Confirmar: ainda procuro' : 'Confirmar: quero sair'}</button>
<p id="m"></p>
<script>
document.getElementById('b').onclick = function () {
  var b = this, m = document.getElementById('m'); b.disabled = true; m.textContent = 'Salvando…';
  google.script.run
    .withSuccessHandler(function (txt) { b.remove(); m.textContent = txt; })
    .withFailureHandler(function (err) { b.disabled = false; m.textContent = 'Não foi possível salvar: ' + err.message; })
    .responder('${t}', '${r}');
};
</script>`;
  return HtmlService.createHtmlOutput(`<style>body{font:16px/1.5 system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 16px;color:#1b1b1b}
button{font:inherit;font-weight:600;padding:10px 18px;border:0;border-radius:6px;background:#1f7a4d;color:#fff;cursor:pointer}button:disabled{opacity:.6}</style>
<p style="color:#555">Banco de Talentos · Egressos de TI · IFRO Campus Ariquemes</p>${corpo}`)
    .setTitle('Banco de Talentos · IFRO Ariquemes').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function responder(t, r) {
  if (t === 'teste') return 'Teste concluído. Nada foi alterado.';
  const trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    const ctl = lerControle_(), c = [...ctl.values()].find(x => x.token && x.token === String(t));
    if (!c) throw new Error('link inválido');
    const hj = hoje(), s = r === 'nao' ? 'saiu' : 'confirmou';
    c.resposta = s; c.respondido = hj;
    salvarControle_(ctl);
    publicar_(D => { D.conferencias[c.chave] = { s, d: hj }; }, 'Egresso respondeu à reconfirmação do Banco de Talentos');
    return s === 'saiu'
      ? 'Pronto, seu perfil saiu do Banco de Talentos. Parabéns pela conquista! Se precisar voltar, é só preencher o formulário de novo.'
      : 'Obrigado! Seu perfil continua no Banco de Talentos. Boa sorte na busca.';
  } finally { trava.releaseLock(); }
}

/* Aba da planilha que guarda quem recebeu e-mail e o que respondeu. Não vai para o site. */
function abaControle_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(ABA_CONTROLE);
  if (!aba) {
    aba = ss.insertSheet(ABA_CONTROLE, ss.getSheets().length);
    aba.getRange(1, 1, 1, TITULOS.length).setValues([TITULOS]).setFontWeight('bold');
    aba.setFrozenRows(1);
  }
  return aba;
}
function lerControle_() {
  const ctl = new Map();
  for (const l of abaControle_().getDataRange().getDisplayValues().slice(1)) {
    const c = {}; COLS.forEach((k, i) => { c[k] = l[i] || ''; });
    if (c.chave) ctl.set(c.chave, c);
  }
  return ctl;
}
function salvarControle_(ctl) {
  const aba = abaControle_(), linhas = [...ctl.values()].map(c => COLS.map(k => c[k] || ''));
  if (aba.getLastRow() > 1) aba.getRange(2, 1, aba.getLastRow() - 1, COLS.length).clearContent();
  if (linhas.length) aba.getRange(2, 1, linhas.length, COLS.length).setNumberFormat('@').setValues(linhas);
}

/* Iguais às de assets/comum.js */
const chave = n => String(n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const dataResp = t => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t || ''); return m ? new Date(+m[3], m[2] - 1, +m[1]) : null; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const hoje = () => Utilities.formatDate(new Date(), FUSO, 'yyyy-MM-dd');
const isoResp = t => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t || ''); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
const dias = iso => Math.floor((new Date(hoje() + 'T00:00:00') - new Date(iso + 'T00:00:00')) / 864e5);

function github_(metodo, corpo) {
  const p = PropertiesService.getScriptProperties();
  const repo = p.getProperty('GITHUB_REPO'), token = p.getProperty('GITHUB_TOKEN');
  if (!repo || !token) throw new Error('Defina GITHUB_REPO e GITHUB_TOKEN em Configurações do projeto › Propriedades do script');
  const opts = { method: metodo, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } };
  if (corpo) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(corpo); }
  const r = UrlFetchApp.fetch('https://api.github.com/repos/' + repo + '/contents/' + ARQ, opts);
  if (r.getResponseCode() >= 300) throw new Error('GitHub ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText());
}
