import './style.css'
import {
  CONSUMO_VAZIO,
  FATORES,
  FONTES,
  type Consumo,
  type Fonte,
  type Relatorio,
  calcularCo2,
  fmt,
  fmtNum,
  gerarRelatorio,
  validarCadastro,
  validarConsumo,
} from './calculo'

/* ------------------------------------------------------------------ */
/* Ambiente                                                            */
/* ------------------------------------------------------------------ */

const params = new URLSearchParams(location.search)
const MODO_CAPTURA = params.has('shot')
const reduzido = () => MODO_CAPTURA || matchMedia('(prefers-reduced-motion: reduce)').matches
if (MODO_CAPTURA) document.documentElement.classList.add('captura')

const $ = <T extends HTMLElement = HTMLElement>(sel: string, raiz: ParentNode = document) =>
  raiz.querySelector(sel) as T
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/* ------------------------------------------------------------------ */
/* Dados de exemplo: os mesmos de database/db.py                       */
/* ------------------------------------------------------------------ */

const EXEMPLO = {
  cnpj: '12345678000190',
  nome: 'Empresa Exemplo Ltda',
  frota: 5,
  consumos: [
    { ...CONSUMO_VAZIO, combustivel: 150, energia: 500 },
    { ...CONSUMO_VAZIO, combustivel: 200, energia: 450 },
  ] as Consumo[],
}

const estado = {
  empresa: { cnpj: EXEMPLO.cnpj, nome: EXEMPLO.nome, frota: EXEMPLO.frota },
  consumos: EXEMPLO.consumos.map((c) => ({ ...c })),
}

/* ------------------------------------------------------------------ */
/* Campo de símbolos                                                   */
/* ------------------------------------------------------------------ */

const SIMBOLOS = ['CO₂', 'kWh', 'L', 'km', 'kg', '{ }', '( )', '/', '<', '>', 'Σ', '÷', '×', '+', '=', '2.68', '0.08', '#', 'λ', '*', '::', '[ ]', '01', '1000', '§', 't']

function montarCampo() {
  const campo = $('.campo')
  const colunas = 24
  const linhas = 13
  let semente = 42
  const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647)
  const frag = document.createDocumentFragment()
  for (let i = 0; i < colunas * linhas; i++) {
    const s = document.createElement('span')
    s.textContent = SIMBOLOS[Math.floor(rnd() * SIMBOLOS.length)]
    const r = rnd()
    if (r < 0.16) {
      s.className = 'pisca'
      s.style.animationDelay = `${(rnd() * 6).toFixed(2)}s`
      s.style.animationDuration = `${(3 + rnd() * 4).toFixed(2)}s`
    } else if (r < 0.2) s.className = 'aceso'
    frag.appendChild(s)
  }
  campo.style.setProperty('--colunas', String(colunas))
  campo.appendChild(frag)
}

/* ------------------------------------------------------------------ */
/* Animação de números                                                 */
/* ------------------------------------------------------------------ */

const ultimos = new WeakMap<HTMLElement, number>()
function animarNumero(el: HTMLElement, alvo: number, formatar: (n: number) => string) {
  const inicio = ultimos.get(el) ?? 0
  ultimos.set(el, alvo)
  if (reduzido() || inicio === alvo) {
    el.textContent = formatar(alvo)
    return
  }
  const t0 = performance.now()
  const dur = 650
  const passo = (t: number) => {
    const p = Math.min(1, (t - t0) / dur)
    const e = 1 - Math.pow(1 - p, 3)
    el.textContent = formatar(inicio + (alvo - inicio) * e)
    if (p < 1) requestAnimationFrame(passo)
  }
  requestAnimationFrame(passo)
}

function desenharBarra(el: HTMLElement, rel: Relatorio) {
  if (rel.totalKg <= 0) {
    el.innerHTML = '<span class="barra-vazia"></span>'
    return
  }
  el.innerHTML = FONTES.filter((f) => rel.porFonteKg[f.chave] > 0)
    .map((f) => {
      const pct = (rel.porFonteKg[f.chave] / rel.totalKg) * 100
      return `<span style="--cor:${f.cor};flex-basis:${pct}%" title="${f.rotulo}: ${fmt(pct, 1)}%"></span>`
    })
    .join('')
}

/* ------------------------------------------------------------------ */
/* Topo: relatório da empresa de exemplo                               */
/* ------------------------------------------------------------------ */

function montarHero() {
  const rel = gerarRelatorio(EXEMPLO.consumos, EXEMPLO.frota)
  animarNumero($('#hero-total'), rel.totalT, (n) => fmt(n, 3))
  $('#hero-frota').textContent = `${EXEMPLO.frota} veículos`
  $('#hero-veiculo').textContent = `${fmt(rel.porVeiculoT ?? 0, 3)} t`
  $("#hero-consumos").textContent = String(EXEMPLO.consumos.length)
  desenharBarra($('#hero-barra'), rel)
}

/* ------------------------------------------------------------------ */
/* Calculadora                                                         */
/* ------------------------------------------------------------------ */

const formEmpresa = $<HTMLFormElement>('#form-empresa')
const formConsumo = $<HTMLFormElement>('#form-consumo')

function preencherEmpresa() {
  const f = formEmpresa.elements as HTMLFormControlsCollection & Record<string, HTMLInputElement>
  f.cnpj.value = estado.empresa.cnpj
  f.nome.value = estado.empresa.nome
  f.frota.value = String(estado.empresa.frota)
}

function mensagem(el: HTMLElement, texto: string, tipo: 'ok' | 'erro' | '') {
  el.textContent = texto
  el.dataset.tipo = tipo
}

function validarEmpresa() {
  const f = formEmpresa.elements as HTMLFormControlsCollection & Record<string, HTMLInputElement>
  const r = validarCadastro(f.cnpj.value, f.nome.value, f.frota.value)
  const msg = $('#msg-empresa')
  for (const campo of [f.cnpj, f.nome, f.frota]) campo.removeAttribute('aria-invalid')
  if (r.ok) {
    estado.empresa = r.valor
    mensagem(msg, `✓ cadastro válido · ${r.valor.nome} · ${r.valor.frota} veículos`, 'ok')
  } else {
    const alvo = r.erro.includes('CNPJ') ? f.cnpj : r.erro.includes('Nome') ? f.nome : f.frota
    alvo.setAttribute('aria-invalid', 'true')
    mensagem(msg, r.erro, 'erro')
  }
  renderRelatorio()
}

function montarCamposConsumo() {
  $('#campos-consumo').innerHTML = FONTES.map(
    (f) => `
      <label class="campo-form">
        <span><i class="bolinha" style="--cor:${f.cor}"></i>${f.rotulo}</span>
        <div class="com-unidade"><input name="${f.chave}" inputmode="decimal" placeholder="0" autocomplete="off" /><em>${f.unidade}</em></div>
      </label>`,
  ).join('')
}

function registrarConsumo(ev: SubmitEvent) {
  ev.preventDefault()
  const textos = {} as Record<Fonte, string>
  for (const f of FONTES) textos[f.chave] = (formConsumo.elements.namedItem(f.chave) as HTMLInputElement).value
  const r = validarConsumo(textos)
  const msg = $('#msg-consumo')
  if (!r.ok) return mensagem(msg, r.erro, 'erro')
  if (FONTES.every((f) => r.valor[f.chave] === 0))
    return mensagem(msg, 'Informe ao menos um consumo maior que zero.', 'erro')
  estado.consumos.push(r.valor)
  formConsumo.reset()
  mensagem(msg, `✓ consumo registrado · ${fmt(calcularCo2(r.valor), 3)} tCO₂e`, 'ok')
  renderHistorico(estado.consumos.length - 1)
  renderRelatorio()
}

function renderHistorico(novo = -1) {
  const corpo = $('#historico')
  const n = estado.consumos.length
  $('#contagem').textContent = `${n} ${n === 1 ? 'registro' : 'registros'}`
  if (!n) {
    corpo.innerHTML = `<tr><td colspan="8" class="vazio">Nenhum consumo registrado. Use o passo 2 ou carregue o exemplo.</td></tr>`
    return
  }
  corpo.innerHTML = estado.consumos
    .map(
      (c, i) => `
      <tr class="${i === novo ? 'novo' : ''}">
        <td class="mono">${String(i + 1).padStart(2, '0')}</td>
        ${FONTES.map((f) => `<td>${c[f.chave] ? fmtNum(c[f.chave]) : '<span class="apagado">0</span>'}</td>`).join('')}
        <td class="mono destaque">${fmt(calcularCo2(c), 3)}</td>
        <td><button class="remover" type="button" data-i="${i}" aria-label="remover consumo ${i + 1}">×</button></td>
      </tr>`,
    )
    .join('')
}

function renderRelatorio() {
  const rel = gerarRelatorio(estado.consumos, estado.empresa.frota)
  $('#rel-empresa').textContent = `${estado.empresa.nome} · CNPJ ${estado.empresa.cnpj}`
  animarNumero($('#rel-total'), rel.totalT, (n) => fmt(n, 3))
  $('#rel-kg').textContent = `${fmt(rel.totalKg, 2)} kg`
  $('#rel-veiculo').textContent = rel.porVeiculoT === null ? 'sem frota' : `${fmt(rel.porVeiculoT, 3)} t`
  desenharBarra($('#rel-barra'), rel)

  $('#rel-legenda').innerHTML = FONTES.map((f) => {
    const kg = rel.porFonteKg[f.chave]
    const pct = rel.totalKg > 0 ? (kg / rel.totalKg) * 100 : 0
    return `<li class="${kg > 0 ? '' : 'zerado'}">
      <i class="bolinha" style="--cor:${f.cor}"></i>
      <span>${f.rotulo}</span>
      <b>${fmt(kg, 2)} kg</b>
      <em>${fmt(pct, 1)}%</em>
    </li>`
  }).join('')

  const totais = { ...CONSUMO_VAZIO }
  for (const c of estado.consumos) for (const f of FONTES) totais[f.chave] += c[f.chave]
  const linhas = FONTES.filter((f) => totais[f.chave] > 0).map((f) => {
    const q = `${fmtNum(totais[f.chave])} ${f.unidade}`.padEnd(14)
    return `  ${q} × ${String(fmtNum(FATORES[f.chave])).padEnd(7)} = ${fmt(rel.porFonteKg[f.chave], 2)} kg`
  })
  $('#rel-formula').innerHTML = linhas.length
    ? `<span class="c-c"># soma de ${estado.consumos.length} ${estado.consumos.length === 1 ? 'consumo' : 'consumos'}</span>\n${esc(linhas.join('\n'))}\n<span class="c-o">÷ 1000</span> = <b>${fmt(rel.totalT, 3)} tCO₂e</b>`
    : '<span class="c-c"># registre um consumo para ver a conta</span>'
}

function montarCalculadora() {
  montarCamposConsumo()
  preencherEmpresa()
  formEmpresa.addEventListener('input', validarEmpresa)
  formEmpresa.addEventListener('submit', (e) => e.preventDefault())
  formConsumo.addEventListener('submit', registrarConsumo)
  $('#historico').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.remover')
    if (!b) return
    estado.consumos.splice(Number(b.dataset.i), 1)
    renderHistorico()
    renderRelatorio()
  })
  $('#exemplo').addEventListener('click', () => {
    estado.empresa = { cnpj: EXEMPLO.cnpj, nome: EXEMPLO.nome, frota: EXEMPLO.frota }
    estado.consumos = EXEMPLO.consumos.map((c) => ({ ...c }))
    preencherEmpresa()
    validarEmpresa()
    renderHistorico()
    mensagem($('#msg-consumo'), '', '')
  })
  validarEmpresa()
  renderHistorico()
}

/* ------------------------------------------------------------------ */
/* Como funciona: tabela de fatores                                    */
/* ------------------------------------------------------------------ */

function montarFatores() {
  $('#fatores').innerHTML = FONTES.map(
    (f) => `<tr>
      <td><i class="bolinha" style="--cor:${f.cor}"></i>${f.rotulo}</td>
      <td class="mono"><span class="destaque">${fmtNum(FATORES[f.chave])}</span> <span class="apagado">/ ${f.porUnidade}</span></td>
    </tr>`,
  ).join('')
}

/* ------------------------------------------------------------------ */
/* Terminal: sessão real do programa                                   */
/* ------------------------------------------------------------------ */

type Linha = { t: 'cmd' | 'menu' | 'out' | 'ok' | 'ask'; texto: string; resposta?: string }

const MENU: Linha[] = [
  { t: 'out', texto: '' },
  { t: 'menu', texto: '===== MENU - CARBONWISE =====' },
  { t: 'out', texto: '1 - Fazer cadastro' },
  { t: 'out', texto: '2 - Ver benefícios da aplicação' },
  { t: 'out', texto: '3 - Registrar consumo' },
  { t: 'out', texto: '4 - Atualizar frota' },
  { t: 'out', texto: '5 - Excluir empresa' },
  { t: 'out', texto: '0 - PRA SAIR DO PROGRAMA' },
  { t: 'out', texto: '--------------------------------' },
]

const SESSAO: Linha[] = [
  { t: 'cmd', texto: 'python main.py' },
  ...MENU,
  { t: 'ask', texto: 'Escolha uma opção: ', resposta: '1' },
  { t: 'ask', texto: 'CNPJ da empresa: ', resposta: '11222333000144' },
  { t: 'ask', texto: 'Nome da empresa: ', resposta: 'Transportes Exemplo' },
  { t: 'ask', texto: 'Digite a quantidade de veiculos da frota: ', resposta: '12' },
  { t: 'out', texto: '' },
  { t: 'ok', texto: 'Cadastro realizado com sucesso!' },
  { t: 'out', texto: '   CNPJ  : 11222333000144' },
  { t: 'out', texto: '   Nome  : Transportes Exemplo' },
  { t: 'out', texto: '   Frota : 12 veículos' },
  ...MENU,
  { t: 'ask', texto: 'Escolha uma opção: ', resposta: '3' },
  { t: 'ask', texto: 'CNPJ da empresa: ', resposta: '11222333000144' },
  { t: 'ask', texto: 'Consumo combustível em L: ', resposta: '150' },
  { t: 'ask', texto: 'Consumo de energia elétrica em kWh: ', resposta: '500' },
  ...MENU,
  { t: 'ask', texto: 'Escolha uma opção: ', resposta: '0' },
]

function linhaHtml(l: Linha, resposta = l.resposta ?? '') {
  switch (l.t) {
    case 'cmd':
      return `<span class="t-prompt">$</span> <b>${esc(l.texto)}</b>`
    case 'menu':
      return `<span class="t-menu">${esc(l.texto)}</span>`
    case 'ok':
      return `<span class="t-ok">${esc(l.texto)}</span>`
    case 'ask':
      return `<span class="t-ask">${esc(l.texto)}</span><b class="t-in">${esc(resposta)}</b>`
    default:
      return esc(l.texto)
  }
}

let execucao = 0
async function tocarTerminal() {
  const corpo = $('#terminal-corpo')
  const id = ++execucao
  if (reduzido()) {
    corpo.innerHTML = SESSAO.map((l) => linhaHtml(l)).join('\n') + '\n<span class="t-prompt">$</span> <span class="cursor"></span>'
    if (MODO_CAPTURA) corpo.scrollTop = 0
    return
  }
  const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const feitas: string[] = []
  const pintar = (atual = '') => {
    corpo.innerHTML = [...feitas, atual + '<span class="cursor"></span>'].join('\n')
    corpo.scrollTop = corpo.scrollHeight
  }
  for (const l of SESSAO) {
    if (id !== execucao) return
    if (l.t === 'cmd' || l.t === 'ask') {
      const digitado = l.t === 'cmd' ? l.texto : (l.resposta ?? '')
      for (let i = 0; i <= digitado.length; i++) {
        if (id !== execucao) return
        pintar(l.t === 'cmd' ? linhaHtml({ ...l, texto: digitado.slice(0, i) }) : linhaHtml(l, digitado.slice(0, i)))
        await espera(l.t === 'cmd' ? 55 : 45)
      }
      feitas.push(linhaHtml(l))
      await espera(260)
    } else {
      feitas.push(linhaHtml(l))
      pintar()
      await espera(l.t === 'menu' ? 160 : 40)
    }
  }
  feitas.push('<span class="t-prompt">$</span> ')
  pintar(feitas.pop())
}

function montarTerminal() {
  const term = $('.terminal')
  let iniciado = false
  new IntersectionObserver(
    (entradas, obs) => {
      if (entradas.some((e) => e.isIntersecting) && !iniciado) {
        iniciado = true
        tocarTerminal()
        obs.disconnect()
      }
    },
    { threshold: 0.25 },
  ).observe(term)
  $('#replay').addEventListener('click', () => tocarTerminal())
}

/* ------------------------------------------------------------------ */
/* Rolagem: revelar seções e barra de progresso                        */
/* ------------------------------------------------------------------ */

function montarRolagem() {
  const itens = document.querySelectorAll<HTMLElement>('.revelar')
  if (reduzido()) itens.forEach((el) => el.classList.add('visivel'))
  else {
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas)
          if (e.isIntersecting) {
            e.target.classList.add('visivel')
            obs.unobserve(e.target)
          }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    )
    itens.forEach((el) => obs.observe(el))
  }

  const barra = $('.progresso')
  const atualizar = () => {
    const max = document.documentElement.scrollHeight - innerHeight
    barra.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`
  }
  addEventListener('scroll', atualizar, { passive: true })
  atualizar()
}

/* ------------------------------------------------------------------ */

montarCampo()
montarHero()
montarCalculadora()
montarFatores()
montarTerminal()
montarRolagem()

if (MODO_CAPTURA) {
  // capturas 1200x750 para o portfólio: isola a seção pedida em vez de rolar
  const alvo = params.get('shot')
  const el = alvo && alvo !== 'inicio' ? document.getElementById(alvo) : null
  if (el) {
    document.documentElement.classList.add('captura-secao')
    el.classList.add('alvo')
    el.style.marginTop = `${Number(params.get('y') ?? 0)}px`
  }
}
