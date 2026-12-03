/* ============================================================
   PROPOSTAS: quem abriu e o que escolheu
   As propostas são os arquivos proposta/p/<id>.json do site.
   As aberturas e as escolhas vêm do banco (proposta.sql).
   ============================================================ */
const PROPOSTA_BASE = new URL("../proposta/", location.href).href;   /* no ar: https://rodrigopress.github.io/portfolio/proposta/ */
const REPO_PROPOSTAS = "https://api.github.com/repos/rodrigopress/portfolio/contents/proposta/p";
const CHAVE_VISTO = "propostasVistoEm";

const Propostas = { carregado: false, carregando: null, lista: [], visitas: [], respostas: [], validadeDias: 15, faltaBanco: "" };

const horaBR = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
};
const reaisCurto = (v) => "R$ " + Math.round(num(v)).toLocaleString("pt-BR");

/* quais propostas existem: a lista do index.json + o que estiver na pasta do GitHub */
async function idsDasPropostas() {
  const ids = new Map();
  try {
    const r = await fetch(PROPOSTA_BASE + "p/index.json?x=" + Date.now(), { cache: "no-store" });
    if (r.ok) ((await r.json()).propostas || []).forEach(p => p && p.id && ids.set(String(p.id), p.criado || ""));
  } catch (e) {}
  try {
    const r = await fetch(REPO_PROPOSTAS, { cache: "no-store" });
    if (r.ok) (await r.json()).forEach(f => {
      const m = /^([a-z0-9-]+)\.json$/i.exec(f.name || "");
      if (m && m[1] !== "index" && !ids.has(m[1])) ids.set(m[1], "");
    });
  } catch (e) {}
  return [...ids.keys()];
}

async function carregaPropostas(forcar) {
  if (Propostas.carregando && !forcar) return Propostas.carregando;
  Propostas.carregando = (async () => {
    try {
      const v = await fetch(PROPOSTA_BASE + "valores.json?x=" + Date.now(), { cache: "no-store" });
      if (v.ok) Propostas.validadeDias = num((await v.json()).validadeDias) || 15;
    } catch (e) {}
    const ids = await idsDasPropostas();
    const arquivos = await Promise.all(ids.map(async id => {
      try {
        const r = await fetch(PROPOSTA_BASE + "p/" + id + ".json?x=" + Date.now(), { cache: "no-store" });
        if (!r.ok) return null;
        return { id, ...(await r.json()) };
      } catch (e) { return null; }
    }));
    Propostas.lista = arquivos.filter(Boolean);
    Propostas.faltaBanco = "";
    const le = async (tabela, limite) => {
      try {
        const { data, error } = await window.banco.from(tabela).select("*").order("criado_em", { ascending: true }).limit(limite);
        if (error) throw error;
        return data || [];
      } catch (e) { console.warn("[propostas]", tabela, e); return null; }
    };
    const [visitas, respostas] = await Promise.all([le("proposta_visitas", 20000), le("proposta_respostas", 5000)]);
    /* se as tabelas ainda não existem, a aba avisa e o resto do painel segue igual */
    if (visitas === null || respostas === null) {
      Propostas.faltaBanco = "Falta rodar o arquivo proposta.sql no Supabase. Sem ele, o painel não sabe quem abriu nem o que as marcas escolheram.";
    }
    Propostas.visitas = visitas || [];
    Propostas.respostas = respostas || [];
    Propostas.carregado = true;
    atualizaSelo();
  })();
  return Propostas.carregando;
}

/* número de novidades ao lado de "Propostas" no menu */
function novidades() {
  let visto = 0;
  try { visto = Number(localStorage.getItem(CHAVE_VISTO)) || 0; } catch (e) {}
  const nova = (l) => new Date(l.criado_em).getTime() > visto;
  return Propostas.visitas.filter(nova).length + Propostas.respostas.filter(nova).length;
}
function atualizaSelo() {
  const item = document.querySelector('.menu-item[data-aba="propostas"]');
  if (!item) return;
  let selo = item.querySelector(".selo-novo");
  const n = Painel.abaAtual === "propostas" ? 0 : novidades();
  if (!n) { selo && selo.remove(); return; }
  if (!selo) { selo = document.createElement("span"); selo.className = "selo-novo"; item.appendChild(selo); }
  selo.textContent = n > 99 ? "99+" : String(n);
  selo.setAttribute("aria-label", plural(n, "novidade", "novidades"));
}

function linhaProposta(p) {
  const minhas = Propostas.visitas.filter(v => v.proposta === p.id);
  const escolhas = Propostas.respostas.filter(r => r.proposta === p.id);
  const ultima = escolhas[escolhas.length - 1];
  const envio = p.dataEnvio ? String(p.dataEnvio).slice(0, 10) : "";
  let validade = "";
  if (envio) {
    const vence = dataDeISO(envio); vence.setDate(vence.getDate() + Propostas.validadeDias);
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    validade = hoje > vence
      ? `<span class="pilula" style="background:#efe6df;color:#7a4a32">Expirada em ${dataBR(isoDe(vence))}</span>`
      : `<span class="pilula" style="background:var(--oliva-suave);color:var(--oliva-escuro)">Até ${dataBR(isoDe(vence))}</span>`;
  }
  const abriu = minhas.length
    ? `${esc(horaBR(minhas[minhas.length - 1].criado_em))}<small style="display:block;color:var(--apagado)">${plural(minhas.length, "abertura", "aberturas")}${minhas.length > 1 ? ` · 1ª em ${esc(horaBR(minhas[0].criado_em))}` : ""}</small>`
    : `<span style="color:var(--apagado)">Ainda não abriu</span>`;
  const escolha = ultima
    ? `${esc((ultima.itens || []).map(i => i.nome).join(" + "))}<small style="display:block;color:var(--apagado)">${reaisCurto(ultima.total)}${ultima.mensal ? "/mês" : ""} · ${esc(horaBR(ultima.criado_em))}${escolhas.length > 1 ? ` · ${escolhas.length} envios` : ""}</small>`
    : `<span style="color:var(--apagado)">Ainda não escolheu</span>`;
  const link = PROPOSTA_BASE + "?id=" + encodeURIComponent(p.id);
  return `<tr>
    <td><strong style="font-weight:400">${esc(p.marca || p.id)}</strong>${p.contato ? `<small style="display:block;color:var(--apagado)">${esc(p.contato)}</small>` : ""}
      <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
        <button class="btn" type="button" data-copiar="${esc(link)}" style="padding:3px 9px;font-size:11.5px">${ICONES.link}Copiar link</button>
        <a class="btn" href="${esc(link)}&previa=1" target="_blank" rel="noopener" style="padding:3px 9px;font-size:11.5px">${ICONES.olho}Ver</a>
      </div></td>
    <td style="white-space:nowrap">${envio ? dataBR(envio) : ""}</td>
    <td>${abriu}</td>
    <td>${escolha}</td>
    <td style="white-space:nowrap">${validade}</td>
  </tr>`;
}

Painel.abas.propostas = {
  titulo: "Propostas",
  desenha(secao) {
    try { localStorage.setItem(CHAVE_VISTO, String(Date.now())); } catch (e) {}
    if (!Propostas.carregado) {
      secao.innerHTML = '<div class="cartao vazio">Carregando as propostas...</div>';
      carregaPropostas().then(() => { if (Painel.abaAtual === "propostas") desenhaAba("propostas"); });
      return;
    }
    atualizaSelo();
    const lista = [...Propostas.lista].sort((a, b) => String(b.dataEnvio || "").localeCompare(String(a.dataEnvio || "")));
    const abertas = lista.filter(p => Propostas.visitas.some(v => v.proposta === p.id)).length;
    const comEscolha = lista.filter(p => Propostas.respostas.some(r => r.proposta === p.id)).length;
    const gerais = Propostas.respostas.filter(r => r.proposta === "geral" || !lista.some(p => p.id === r.proposta));
    secao.innerHTML = `
      ${Propostas.faltaBanco ? `<div class="alerta">${esc(Propostas.faltaBanco)}</div>` : ""}
      <div class="faixa">
        <div><span>Propostas</span><strong>${lista.length}</strong></div>
        <div><span>Marcas que abriram</span><strong>${abertas}</strong></div>
        <div><span>Marcas que escolheram</span><strong>${comEscolha}</strong></div>
        <div><span>Aberturas no total</span><strong>${Propostas.visitas.length}</strong></div>
      </div>
      <div class="cartao">
        <div class="ferramentas">
          <span style="font-size:12.5px;color:var(--suave)">Para criar uma proposta nova: um arquivo <b>proposta/p/&lt;nome&gt;.json</b> no GitHub. As suas aberturas (logado aqui ou pelo botão Ver) não contam.</span>
          <button class="btn" type="button" data-recarregar style="margin-left:auto">Atualizar</button>
        </div>
        <div class="rola">${lista.length ? `<table>
          <thead><tr><th>Marca</th><th>Enviada em</th><th>Marca abriu</th><th>Escolha da marca</th><th>Validade</th></tr></thead>
          <tbody>${lista.map(linhaProposta).join("")}</tbody></table>` : `<div class="vazio">Nenhuma proposta ainda. Crie o arquivo proposta/p/&lt;nome&gt;.json no GitHub.</div>`}</div>
      </div>
      ${gerais.length ? `<div class="cartao" style="margin-top:16px">
        <div class="cartao-cabeca"><h2>Escolhas pela versão geral (sem link de marca)</h2></div>
        <div class="rola"><table><thead><tr><th>Marca</th><th>Escolha</th><th>Total</th><th>Quando</th></tr></thead>
        <tbody>${gerais.slice().reverse().map(r => `<tr><td>${esc(r.marca || "Sem nome")}</td><td>${esc((r.itens || []).map(i => i.nome).join(" + "))}</td><td style="white-space:nowrap">${reaisCurto(r.total)}${r.mensal ? "/mês" : ""}</td><td style="white-space:nowrap">${esc(horaBR(r.criado_em))}</td></tr>`).join("")}</tbody></table></div>
      </div>` : ""}`;
    $$("[data-copiar]", secao).forEach(b => b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(b.dataset.copiar); recado("Link copiado. É só colar no WhatsApp da marca."); }
      catch (e) { prompt("Copie o link:", b.dataset.copiar); }
    }));
    $("[data-recarregar]", secao).addEventListener("click", async () => {
      Propostas.carregado = false;
      await carregaPropostas(true);
      desenhaAba("propostas");
      recado("Propostas atualizadas.");
    });
  }
};

/* assim que o painel abre, busca as propostas pra mostrar o número de novidades */
(async () => {
  const sessao = await sessaoConferida;
  if (!sessao) return;
  if (document.readyState === "loading") await new Promise(r => document.addEventListener("DOMContentLoaded", r));
  carregaPropostas();
})();
