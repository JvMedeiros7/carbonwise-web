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
  lerNumero,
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
const icone = (id: string) => `<svg class="icone" aria-hidden="true"><use href="#i-${id}" /></svg>`

/** Limites dos controles deslizantes (o campo de texto aceita valores maiores). */
const LIMITES: Record<Fonte, { max: number; passo: number }> = {
  energia: { max: 5000, passo: 10 },
  combustivel: { max: 2000, passo: 5 },
  transporte: { max: 10000, passo: 50 },
  residuos: { max: 2000, passo: 10 },
  agua: { max: 50000, passo: 500 },
}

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
/* Números animados                                                    */
/* ------------------------------------------------------------------ */

const ultimos = new WeakMap<Element, number>()
function animarNumero(el: Element, alvo: number, formatar: (n: number) => string) {
  const inicio = ultimos.get(el) ?? 0
  ultimos.set(el, alvo)
  if (reduzido() || inicio === alvo) {
    el.textContent = formatar(alvo)
    return
  }
  const t0 = performance.now()
  const passo = (t: number) => {
    const p = Math.min(1, (t - t0) / 700)
    el.textContent = formatar(inicio + (alvo - inicio) * (1 - Math.pow(1 - p, 3)))
    if (p < 1) requestAnimationFrame(passo)
  }
  requestAnimationFrame(passo)
}

/* ------------------------------------------------------------------ */
/* Anéis de crescimento: um anel por fonte, o arco é a fatia do total  */
/* ------------------------------------------------------------------ */

function montarAnel(alvo: HTMLElement, tamanho: number) {
  const c = tamanho / 2
  const espessura = tamanho * 0.052
  const vao = tamanho * 0.018
  const raioExterno = c - espessura / 2 - 2
  const aneis = FONTES.map((f, i) => {
    const r = raioExterno - i * (espessura + vao)
    const circ = 2 * Math.PI * r
    return `
      <circle class="anel-trilho" cx="${c}" cy="${c}" r="${r}" stroke-width="${espessura}" />
      <circle class="anel-arco" data-fonte="${f.chave}" data-circ="${circ}" cx="${c}" cy="${c}" r="${r}"
        stroke="${f.cor}" stroke-width="${espessura}" stroke-dasharray="0 ${circ}"
        transform="rotate(-90 ${c} ${c})" />`
  }).join('')
  const miolo = raioExterno - FONTES.length * (espessura + vao)
  const linhas = [0.32, 0.55, 0.78].map((k) => `<circle class="anel-veio" cx="${c}" cy="${c}" r="${miolo * k}" />`).join('')
  alvo.innerHTML = `
    <svg viewBox="0 0 ${tamanho} ${tamanho}" role="img" aria-label="emissões por fonte">${aneis}${linhas}</svg>
    <div class="anel-centro"><b class="anel-total">0,000</b><span>tCO₂e</span></div>`
}

function pintarAnel(alvo: HTMLElement, rel: Relatorio) {
  alvo.querySelectorAll<SVGCircleElement>('.anel-arco').forEach((arco) => {
    const fonte = arco.dataset.fonte as Fonte
    const circ = Number(arco.dataset.circ)
    const fatia = rel.totalKg > 0 ? rel.porFonteKg[fonte] / rel.totalKg : 0
    const comp = fatia > 0 ? Math.max(fatia * circ, 2) : 0
    arco.setAttribute('stroke-dasharray', `${comp} ${circ}`)
    arco.style.opacity = comp > 0 ? '1' : '0'
  })
  animarNumero(alvo.querySelector('.anel-total')!, rel.totalT, (n) => fmt(n, 3))
}

function legendaHtml(rel: Relatorio, compacta = false) {
  return FONTES.map((f) => {
    const kg = rel.porFonteKg[f.chave]
    const pct = rel.totalKg > 0 ? (kg / rel.totalKg) * 100 : 0
    if (compacta && kg <= 0) return ''
    return `<li class="${kg > 0 ? '' : 'zerado'}" style="--cor:${f.cor}">
      ${icone(f.chave)}<span>${f.rotulo}</span><b>${fmt(kg, 2)} kg</b><em>${fmt(pct, 1)}%</em>
    </li>`
  }).join('')
}

/* ------------------------------------------------------------------ */
/* Atmosfera: moléculas de CO₂ subindo e folhas caindo                 */
/* ------------------------------------------------------------------ */

function montarAtmosfera() {
  const canvas = $<HTMLCanvasElement>('.atmosfera')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  let semente = 11
  const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647)
  let w = 0
  let h = 0
  const dpr = Math.min(2, devicePixelRatio || 1)

  type Particula = { x: number; y: number; v: number; giro: number; ang: number; tam: number; tipo: 'co2' | 'folha'; fase: number }
  const particulas: Particula[] = []
  const nova = (inicio: boolean): Particula => {
    const folha = rnd() < 0.22
    return {
      x: rnd() * w,
      y: inicio ? rnd() * h : folha ? -20 : h + 20,
      v: folha ? 0.25 + rnd() * 0.35 : -(0.18 + rnd() * 0.4),
      giro: (rnd() - 0.5) * 0.01,
      ang: rnd() * Math.PI * 2,
      tam: folha ? 7 + rnd() * 6 : 5 + rnd() * 9,
      tipo: folha ? 'folha' : 'co2',
      fase: rnd() * 100,
    }
  }

  const redimensionar = () => {
    w = canvas.clientWidth
    h = canvas.clientHeight
    canvas.width = w * dpr
    canvas.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (!particulas.length) for (let i = 0; i < Math.round(w / 32); i++) particulas.push(nova(true))
  }

  const desenharCo2 = (p: Particula, alfa: number) => {
    const r = p.tam
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(p.ang)
    ctx.globalAlpha = alfa
    ctx.strokeStyle = 'rgba(200,241,105,0.55)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(-r * 1.6, 0)
    ctx.lineTo(r * 1.6, 0)
    ctx.stroke()
    ctx.fillStyle = 'rgba(234,242,227,0.10)'
    for (const [dx, rr] of [[-r * 1.9, r * 0.7], [0, r], [r * 1.9, r * 0.7]] as const) {
      ctx.beginPath()
      ctx.arc(dx, 0, rr, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    ctx.restore()
  }

  const desenharFolha = (p: Particula, alfa: number) => {
    const r = p.tam
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(p.ang)
    ctx.globalAlpha = alfa
    ctx.fillStyle = 'rgba(95,211,141,0.55)'
    ctx.beginPath()
    ctx.moveTo(0, -r)
    ctx.quadraticCurveTo(r * 0.9, 0, 0, r)
    ctx.quadraticCurveTo(-r * 0.9, 0, 0, -r)
    ctx.fill()
    ctx.strokeStyle = 'rgba(7,20,13,0.6)'
    ctx.beginPath()
    ctx.moveTo(0, -r * 0.8)
    ctx.lineTo(0, r * 0.8)
    ctx.stroke()
    ctx.restore()
  }

  const quadro = (t: number) => {
    ctx.clearRect(0, 0, w, h)
    for (let i = 0; i < particulas.length; i++) {
      const p = particulas[i]
      if (!reduzido()) {
        p.y += p.v
        p.x += Math.sin((t / 1000 + p.fase) * (p.tipo === 'folha' ? 1.4 : 0.6)) * (p.tipo === 'folha' ? 0.6 : 0.25)
        p.ang += p.tipo === 'folha' ? p.giro * 3 : p.giro
        if (p.y < -30 || p.y > h + 30) particulas[i] = nova(false)
      }
      const alfa = Math.max(0, Math.min(1, p.tipo === 'co2' ? (p.y / h) * 1.2 : 1 - p.y / h))
      if (p.tipo === 'co2') desenharCo2(p, alfa)
      else desenharFolha(p, alfa * 0.9)
    }
  }

  redimensionar()
  addEventListener('resize', redimensionar)
  if (reduzido()) {
    quadro(0)
    return
  }
  let ativo = true
  new IntersectionObserver((e) => (ativo = e[0].isIntersecting)).observe(canvas)
  const laco = (t: number) => {
    if (ativo) quadro(t)
    requestAnimationFrame(laco)
  }
  requestAnimationFrame(laco)
}

/* ------------------------------------------------------------------ */
/* Topo: anel da empresa de exemplo                                    */
/* ------------------------------------------------------------------ */

function montarHero() {
  const alvo = $('#anel-hero')
  montarAnel(alvo, 240)
  const rel = gerarRelatorio(EXEMPLO.consumos, EXEMPLO.frota)
  setTimeout(() => pintarAnel(alvo, rel), reduzido() ? 0 : 350)
  $('#hero-legenda').innerHTML =
    legendaHtml(rel, true) +
    `<li class="hero-veiculo"><span>por veículo</span><b>${fmt(rel.porVeiculoT ?? 0, 3)} t</b></li>`
}

/* ------------------------------------------------------------------ */
/* Calculadora                                                         */
/* ------------------------------------------------------------------ */

const formEmpresa = $<HTMLFormElement>('#form-empresa')
const formConsumo = $<HTMLFormElement>('#form-consumo')
type Campos = HTMLFormControlsCollection & Record<string, HTMLInputElement>

function mensagem(el: HTMLElement, texto: string, tipo: 'ok' | 'erro' | '') {
  el.textContent = texto
  el.dataset.tipo = tipo
}

function preencherEmpresa() {
  const f = formEmpresa.elements as Campos
  f.cnpj.value = estado.empresa.cnpj
  f.nome.value = estado.empresa.nome
  f.frota.value = String(estado.empresa.frota)
}

function validarEmpresa() {
  const f = formEmpresa.elements as Campos
  const r = validarCadastro(f.cnpj.value, f.nome.value, f.frota.value)
  const msg = $('#msg-empresa')
  for (const campo of [f.cnpj, f.nome, f.frota]) campo.removeAttribute('aria-invalid')
  if (r.ok) {
    estado.empresa = r.valor
    mensagem(msg, `✓ cadastro válido: ${r.valor.nome}, ${r.valor.frota} veículos`, 'ok')
  } else {
    const alvo = r.erro.includes('CNPJ') ? f.cnpj : r.erro.includes('Nome') ? f.nome : f.frota
    alvo.setAttribute('aria-invalid', 'true')
    mensagem(msg, r.erro, 'erro')
  }
  renderRelatorio()
}

function montarCamposConsumo() {
  $('#campos-consumo').innerHTML = FONTES.map((f) => {
    const lim = LIMITES[f.chave]
    return `
      <div class="fonte" style="--cor:${f.cor}">
        <label class="fonte-rotulo" for="n-${f.chave}">${icone(f.chave)}<span>${f.rotulo}</span>
          <small>${fmtNum(FATORES[f.chave])} kg CO₂e / ${f.porUnidade}</small></label>
        <input class="deslizante" type="range" min="0" max="${lim.max}" step="${lim.passo}" value="0"
          data-fonte="${f.chave}" aria-label="${f.rotulo} (${f.unidade})" style="--p:0%" />
        <div class="com-unidade"><input id="n-${f.chave}" name="${f.chave}" inputmode="decimal" placeholder="0"
          autocomplete="off" /><em>${f.unidade}</em></div>
      </div>`
  }).join('')
}

function lerTextos() {
  const textos = {} as Record<Fonte, string>
  for (const f of FONTES) textos[f.chave] = (formConsumo.elements.namedItem(f.chave) as HTMLInputElement).value
  return textos
}

function atualizarPrevia() {
  const r = validarConsumo(lerTextos())
  $('#previa').innerHTML = r.ok
    ? `este registro: <b>${fmt(calcularCo2(r.valor), 3)} tCO₂e</b>`
    : `este registro: <b class="erro">valor inválido</b>`
}

function sincronizarDeslizante(fonte: Fonte, valor: number) {
  const d = formConsumo.querySelector<HTMLInputElement>(`.deslizante[data-fonte="${fonte}"]`)!
  const lim = LIMITES[fonte]
  d.value = String(Math.min(valor, lim.max))
  d.style.setProperty('--p', `${(Math.min(valor, lim.max) / lim.max) * 100}%`)
}

function registrarConsumo(ev: SubmitEvent) {
  ev.preventDefault()
  const r = validarConsumo(lerTextos())
  const msg = $('#msg-consumo')
  if (!r.ok) return mensagem(msg, r.erro, 'erro')
  if (FONTES.every((f) => r.valor[f.chave] === 0)) return mensagem(msg, 'Informe ao menos um consumo maior que zero.', 'erro')
  estado.consumos.push(r.valor)
  formConsumo.reset()
  for (const f of FONTES) sincronizarDeslizante(f.chave, 0)
  atualizarPrevia()
  mensagem(msg, `✓ consumo registrado: ${fmt(calcularCo2(r.valor), 3)} tCO₂e`, 'ok')
  renderHistorico(estado.consumos.length - 1)
  renderRelatorio()
}

function renderHistorico(novo = -1) {
  const lista = $('#historico')
  const n = estado.consumos.length
  $('#contagem').textContent = `${n} ${n === 1 ? 'registro' : 'registros'}`
  if (!n) {
    lista.innerHTML = `<li class="vazio">Nenhum consumo registrado ainda. Use o passo 2 ou carregue o exemplo.</li>`
    return
  }
  lista.innerHTML = estado.consumos
    .map((c, i) => {
      const t = calcularCo2(c)
      const kg = t * 1000
      const partes = FONTES.filter((f) => c[f.chave] > 0)
      const barra = partes
        .map((f) => `<span style="--cor:${f.cor};flex-basis:${((c[f.chave] * FATORES[f.chave]) / kg) * 100}%"></span>`)
        .join('')
      const resumo = partes.map((f) => `${fmtNum(c[f.chave])} ${f.unidade}`).join(' · ')
      return `<li class="${i === novo ? 'novo' : ''}">
        <span class="num">${String(i + 1).padStart(2, '0')}</span>
        <div class="reg"><p>${resumo}</p><div class="mini-barra">${barra}</div></div>
        <b>${fmt(t, 3)} t</b>
        <button class="remover" type="button" data-i="${i}" aria-label="remover consumo ${i + 1}">×</button>
      </li>`
    })
    .join('')
}

function renderRelatorio() {
  const rel = gerarRelatorio(estado.consumos, estado.empresa.frota)
  $('#rel-empresa').textContent = estado.empresa.nome
  pintarAnel($('#anel-rel'), rel)
  $('#rel-kg').textContent = `${fmt(rel.totalKg, 2)} kg`
  $('#rel-veiculo').textContent = rel.porVeiculoT === null ? 'sem frota' : `${fmt(rel.porVeiculoT, 3)} t`
  $('#rel-legenda').innerHTML = legendaHtml(rel)

  const totais = { ...CONSUMO_VAZIO }
  for (const c of estado.consumos) for (const f of FONTES) totais[f.chave] += c[f.chave]
  const linhas = FONTES.filter((f) => totais[f.chave] > 0).map((f) => {
    const q = `${fmtNum(totais[f.chave])} ${f.unidade}`.padEnd(12)
    return `${q} × ${String(fmtNum(FATORES[f.chave])).padEnd(7)} = ${fmt(rel.porFonteKg[f.chave], 2)} kg`
  })
  $('#rel-formula').innerHTML = linhas.length
    ? `<span class="c-c"># soma de ${estado.consumos.length} ${estado.consumos.length === 1 ? 'consumo' : 'consumos'}</span>\n${esc(linhas.join('\n'))}\n<span class="c-o">÷ 1000</span> = <b>${fmt(rel.totalT, 3)} tCO₂e</b>`
    : '<span class="c-c"># registre um consumo para ver a conta</span>'
}

function montarCalculadora() {
  montarAnel($('#anel-rel'), 280)
  montarCamposConsumo()
  preencherEmpresa()
  formEmpresa.addEventListener('input', validarEmpresa)
  formEmpresa.addEventListener('submit', (e) => e.preventDefault())
  formConsumo.addEventListener('submit', registrarConsumo)
  formConsumo.addEventListener('input', (e) => {
    const alvo = e.target as HTMLInputElement
    if (alvo.classList.contains('deslizante')) {
      const fonte = alvo.dataset.fonte as Fonte
      ;(formConsumo.elements.namedItem(fonte) as HTMLInputElement).value = alvo.value === '0' ? '' : alvo.value
      sincronizarDeslizante(fonte, Number(alvo.value))
    } else if (alvo.name) {
      const v = lerNumero(alvo.value)
      if (v !== null && v >= 0) sincronizarDeslizante(alvo.name as Fonte, v)
    }
    atualizarPrevia()
  })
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
/* Como funciona: cartões de fatores                                   */
/* ------------------------------------------------------------------ */

function montarFatores() {
  $('#fatores').innerHTML = FONTES.map(
    (f) => `<li style="--cor:${f.cor}">
      <span class="fator-icone">${icone(f.chave)}</span>
      <p class="fator-nome">${f.rotulo}</p>
      <p class="fator-valor">${fmtNum(FATORES[f.chave])}</p>
      <p class="fator-unidade">kg CO₂e por ${f.porUnidade}</p>
    </li>`,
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
    corpo.scrollTop = 0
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
  pintar('<span class="t-prompt">$</span> ')
}

function montarTerminal() {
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
  ).observe($('.terminal'))
  $('#replay').addEventListener('click', () => tocarTerminal())
}

/* ------------------------------------------------------------------ */
/* Rolagem                                                             */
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
  const topo = $('.topo')
  const atualizar = () => {
    const max = document.documentElement.scrollHeight - innerHeight
    barra.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`
    topo.classList.toggle('rolado', scrollY > 24)
  }
  addEventListener('scroll', atualizar, { passive: true })
  atualizar()
}

/* ------------------------------------------------------------------ */

montarAtmosfera()
montarHero()
montarCalculadora()
montarFatores()
montarTerminal()
montarRolagem()

if (MODO_CAPTURA) {
  // capturas 1200x750 para o portfólio: isola a seção pedida em vez de rolar
  const alvo = params.get('shot')
  const el = alvo && alvo !== 'inicio' ? document.getElementById(alvo) : null
  // ?consumo=combustivel:180,energia:420 preenche o passo 2 (só para as capturas)
  for (const par of (params.get('consumo') ?? '').split(',').filter(Boolean)) {
    const [fonte, valor] = par.split(':')
    const campo = formConsumo.elements.namedItem(fonte) as HTMLInputElement | null
    if (campo) {
      campo.value = valor
      campo.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }
  if (el) {
    document.documentElement.classList.add('captura-secao')
    el.classList.add('alvo')
    el.style.marginTop = `${Number(params.get('y') ?? 0)}px`
  }
}
