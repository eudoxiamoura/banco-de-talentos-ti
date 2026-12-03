/* Banco de Talentos · sincronização automática da planilha com o site
   Cole este arquivo no Apps Script da planilha de respostas (Extensões › Apps Script).
   A cada resposta nova do formulário, regera dados/egressos.json no GitHub.
   A conversão das linhas segue a mesma regra do painel (coordenacao/index.html, função converter). */
const ARQ = 'dados/egressos.json';
const FUSO = 'America/Porto_Velho';

/* Rode uma vez, pelo editor, para criar os acionadores */
function instalar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('aoEnviarFormulario').forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger('sincronizar').timeBased().everyHours(1).create(); /* pega edições e exclusões feitas à mão na planilha */
  Logger.log(sincronizar());
}

function aoEnviarFormulario() { sincronizar(); }

function sincronizar() {
  const trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    const egressos = lerPlanilha();
    for (let tentativa = 1; ; tentativa++) {
      const atual = github('get');
      const D = JSON.parse(Utilities.newBlob(Utilities.base64Decode(atual.content.replace(/\n/g, ''))).getDataAsString('UTF-8'));
      if (JSON.stringify(D.egressos) === JSON.stringify(egressos)) return 'Nada mudou; site já está atualizado.';
      D.egressos = egressos; D.atualizadoEm = hoje(); D.conferencias = D.conferencias || {};
      try {
        github('put', {
          message: 'Atualiza Banco de Talentos pela planilha (' + egressos.length + ' egressos)',
          content: Utilities.base64Encode(JSON.stringify(D, null, 1), Utilities.Charset.UTF_8),
          sha: atual.sha
        });
        return 'Publicado: ' + egressos.length + ' egressos.';
      } catch (e) {
        /* 409: o arquivo mudou no GitHub entre a leitura e a gravação (ex.: painel publicou); tenta de novo */
        if (!/GitHub 409/.test(e.message) || tentativa >= 3) throw e;
        Utilities.sleep(2000);
      }
    }
  } finally { trava.releaseLock(); }
}

function lerPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const aba = ss.getSheets().find(s => s.getFormUrl()) || ss.getSheets()[0];
  const linhas = aba.getDataRange().getDisplayValues();
  const H = linhas[0] || [], col = re => H.findIndex(h => re.test(h));
  const C = { ts: col(/Carimbo/i), nome: col(/Nome completo/i), ano: col(/Ano de conclus/i), li: col(/LinkedIn/i), areas: col(/rea de interesse/i), status: col(/Status/i), cv: col(/Curr/i), obs: col(/Observa/i) };
  if (C.nome < 0 || C.status < 0) throw new Error('Não encontrei as colunas "Nome completo" e "Status profissional atual" na aba ' + aba.getName());
  const limpa = s => String(s || '').replace(/\s+/g, ' ').trim();
  const vistos = new Map();
  for (const c of linhas.slice(1)) {
    const nome = limpa(c[C.nome]); if (!nome) continue;
    let li = limpa(c[C.li]);
    if (/linkedin\.com/i.test(li)) { li = li.split('?')[0]; if (!/^https?:/i.test(li)) li = 'https://' + li; li = li.replace(/^http:/i, 'https:'); } else li = '';
    const cv = limpa(c[C.cv]);
    const r = { ts: limpa(c[C.ts]), nome, ano: limpa(c[C.ano]), li, areas: limpa(c[C.areas]).split(',').map(s => s.trim()).filter(Boolean), status: limpa(c[C.status]), cv: /^https:\/\//.test(cv) ? cv : '', obs: limpa(c[C.obs]) };
    const k = chave(nome), ant = vistos.get(k);
    if (!ant || (dataResp(r.ts) || 0) >= (dataResp(ant.ts) || 0)) vistos.set(k, r); /* fica a resposta mais recente de cada egresso */
  }
  return [...vistos.values()];
}

/* Iguais às de assets/comum.js */
const chave = n => String(n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const dataResp = t => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t || ''); return m ? new Date(+m[3], m[2] - 1, +m[1]) : null; };
const hoje = () => Utilities.formatDate(new Date(), FUSO, 'yyyy-MM-dd');

function github(metodo, corpo) {
  const p = PropertiesService.getScriptProperties();
  const repo = p.getProperty('GITHUB_REPO'), token = p.getProperty('GITHUB_TOKEN');
  if (!repo || !token) throw new Error('Defina GITHUB_REPO e GITHUB_TOKEN em Configurações do projeto › Propriedades do script');
  const opts = { method: metodo, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } };
  if (corpo) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(corpo); }
  const r = UrlFetchApp.fetch('https://api.github.com/repos/' + repo + '/contents/' + ARQ, opts);
  if (r.getResponseCode() >= 300) throw new Error('GitHub ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText());
}
